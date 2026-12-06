using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.WorkLogs;

namespace SolutionPro.Application.Features.WorkLogs;

public class WorkLogService : IWorkLogService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public WorkLogService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IUserDirectory users,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _users = users;
        _timeProvider = timeProvider;
    }

    private Guid CurrentUserId =>
        _currentUser.UserId ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

    private bool CanApprove =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager) ||
        _currentUser.IsInRole(AppRoles.ITSupervisor);

    public async Task<PagedResult<WorkLogDto>> GetListAsync(WorkLogQuery query, CancellationToken cancellationToken)
    {
        var logs = _db.WorkLogs.AsNoTracking();

        if (query.OnlyMine || (!CanApprove && !_currentUser.IsInRole(AppRoles.Auditor)))
        {
            logs = logs.Where(w => w.UserId == CurrentUserId);
        }

        if (query.WorkTaskId.HasValue)
        {
            logs = logs.Where(w => w.WorkTaskId == query.WorkTaskId.Value);
        }

        if (query.UserId.HasValue)
        {
            logs = logs.Where(w => w.UserId == query.UserId.Value);
        }

        if (query.ApprovalStatus.HasValue)
        {
            logs = logs.Where(w => w.ApprovalStatus == query.ApprovalStatus.Value);
        }

        if (query.FromDate.HasValue)
        {
            logs = logs.Where(w => w.WorkDate >= query.FromDate.Value.Date);
        }

        if (query.ToDate.HasValue)
        {
            logs = logs.Where(w => w.WorkDate <= query.ToDate.Value.Date);
        }

        var totalCount = await logs.CountAsync(cancellationToken);

        var page = await logs
            .OrderByDescending(w => w.WorkDate)
            .ThenByDescending(w => w.CreatedAt)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(w => new
            {
                w.Id,
                w.WorkTaskId,
                w.UserId,
                w.WorkDate,
                w.HoursSpent,
                w.Description,
                w.CompletionPercentage,
                w.ApprovalStatus,
                w.ApprovedByUserId,
                w.ApprovedAt,
                w.RejectionReason,
                w.CreatedAt,
                TaskNumber = _db.WorkTasks.Where(t => t.Id == w.WorkTaskId).Select(t => t.TaskNumber).FirstOrDefault() ?? string.Empty,
                TaskTitle = _db.WorkTasks.Where(t => t.Id == w.WorkTaskId).Select(t => t.Title).FirstOrDefault() ?? string.Empty
            })
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            page.Select(p => p.UserId)
                .Concat(page.Where(p => p.ApprovedByUserId.HasValue).Select(p => p.ApprovedByUserId!.Value))
                .Distinct()
                .ToList(),
            cancellationToken);

        return new PagedResult<WorkLogDto>
        {
            Items = page.Select(p => new WorkLogDto
            {
                Id = p.Id,
                WorkTaskId = p.WorkTaskId,
                TaskNumber = p.TaskNumber,
                TaskTitle = p.TaskTitle,
                UserId = p.UserId,
                UserFullName = users.TryGetValue(p.UserId, out var user) ? user.FullName : string.Empty,
                WorkDate = p.WorkDate,
                HoursSpent = p.HoursSpent,
                Description = p.Description,
                CompletionPercentage = p.CompletionPercentage,
                ApprovalStatus = p.ApprovalStatus,
                ApprovedByUserId = p.ApprovedByUserId,
                ApprovedByName = p.ApprovedByUserId.HasValue && users.TryGetValue(p.ApprovedByUserId.Value, out var approver)
                    ? approver.FullName
                    : null,
                ApprovedAt = p.ApprovedAt,
                RejectionReason = p.RejectionReason,
                CreatedAt = p.CreatedAt
            }).ToList(),
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<WorkLogDto> CreateAsync(CreateWorkLogRequest request, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == request.WorkTaskId, cancellationToken)
            ?? throw new NotFoundException("وظیفه", request.WorkTaskId);

        var isAssigned = task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId);
        if (!isAssigned && !CanApprove)
        {
            throw new ForbiddenAccessException("ثبت کارکرد تنها برای مسئولان همان وظیفه مجاز است.");
        }

        if (task.Status is WorkTaskStatus.Cancelled or WorkTaskStatus.Verified)
        {
            throw new DomainException("برای وظیفه لغوشده یا تأییدشده نمی‌توان کارکرد ثبت کرد.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var log = WorkLog.Create(
            task.Id,
            CurrentUserId,
            request.WorkDate,
            request.HoursSpent,
            request.Description,
            request.CompletionPercentage,
            now);

        _db.WorkLogs.Add(log);

        // The first real work report starts the task, keeping the task status in step with reality.
        if (task.Status is WorkTaskStatus.Draft or WorkTaskStatus.Assigned or WorkTaskStatus.Accepted)
        {
            task.ChangeStatus(WorkTaskStatus.InProgress);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDtoAsync(log.Id, cancellationToken);
    }

    public async Task<WorkLogDto> UpdateAsync(Guid id, UpdateWorkLogRequest request, CancellationToken cancellationToken)
    {
        var log = await _db.WorkLogs.FirstOrDefaultAsync(w => w.Id == id, cancellationToken)
            ?? throw new NotFoundException("گزارش کارکرد", id);

        if (log.UserId != CurrentUserId && !CanApprove)
        {
            throw new ForbiddenAccessException("ویرایش گزارش کارکرد دیگران مجاز نیست.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        log.Update(request.WorkDate, request.HoursSpent, request.Description, request.CompletionPercentage, now);

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDtoAsync(log.Id, cancellationToken);
    }

    public async Task<WorkLogDto> ApproveAsync(Guid id, CancellationToken cancellationToken)
    {
        EnsureApprover();

        var log = await _db.WorkLogs.FirstOrDefaultAsync(w => w.Id == id, cancellationToken)
            ?? throw new NotFoundException("گزارش کارکرد", id);

        if (log.UserId == CurrentUserId)
        {
            throw new ForbiddenAccessException("تأیید گزارش کارکرد خود مجاز نیست.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        log.Approve(CurrentUserId, now);

        // Approved progress is the authoritative completion percentage of the task.
        if (log.CompletionPercentage.HasValue)
        {
            var task = await _db.WorkTasks.FirstOrDefaultAsync(t => t.Id == log.WorkTaskId, cancellationToken);
            if (task is not null && task.Status is not (WorkTaskStatus.Cancelled or WorkTaskStatus.Verified))
            {
                task.SetCompletionPercentage(log.CompletionPercentage.Value);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDtoAsync(log.Id, cancellationToken);
    }

    public async Task<WorkLogDto> RejectAsync(Guid id, RejectWorkLogRequest request, CancellationToken cancellationToken)
    {
        EnsureApprover();

        var log = await _db.WorkLogs.FirstOrDefaultAsync(w => w.Id == id, cancellationToken)
            ?? throw new NotFoundException("گزارش کارکرد", id);

        if (log.UserId == CurrentUserId)
        {
            throw new ForbiddenAccessException("بررسی گزارش کارکرد خود مجاز نیست.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        log.Reject(CurrentUserId, request.Reason, now);

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDtoAsync(log.Id, cancellationToken);
    }

    public async Task<TaskEffortSummaryDto> GetTaskSummaryAsync(Guid workTaskId, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Id == workTaskId)
            .Select(t => new { t.Id, t.EstimatedHours, t.CompletionPercentage })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("وظیفه", workTaskId);

        var approved = await _db.WorkLogs
            .Where(w => w.WorkTaskId == workTaskId && w.ApprovalStatus == WorkLogApprovalStatus.Approved)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        var pending = await _db.WorkLogs
            .Where(w => w.WorkTaskId == workTaskId && w.ApprovalStatus == WorkLogApprovalStatus.Pending)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        return new TaskEffortSummaryDto
        {
            WorkTaskId = task.Id,
            EstimatedHours = task.EstimatedHours,
            ApprovedHours = approved,
            PendingHours = pending,
            EffortProgressPercent = task.EstimatedHours <= 0
                ? null
                : Math.Round(approved / task.EstimatedHours * 100m, 1),
            CompletionPercentage = task.CompletionPercentage
        };
    }

    private void EnsureApprover()
    {
        if (!CanApprove)
        {
            throw new ForbiddenAccessException("تأیید یا رد گزارش کارکرد تنها برای مدیر یا سرپرست مجاز است.");
        }
    }

    private async Task<WorkLogDto> BuildDtoAsync(Guid id, CancellationToken cancellationToken)
    {
        var log = await _db.WorkLogs
            .AsNoTracking()
            .FirstAsync(w => w.Id == id, cancellationToken);

        var task = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Id == log.WorkTaskId)
            .Select(t => new { t.TaskNumber, t.Title })
            .FirstAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            new[] { log.UserId }
                .Concat(log.ApprovedByUserId.HasValue ? new[] { log.ApprovedByUserId.Value } : Array.Empty<Guid>())
                .ToList(),
            cancellationToken);

        return new WorkLogDto
        {
            Id = log.Id,
            WorkTaskId = log.WorkTaskId,
            TaskNumber = task.TaskNumber,
            TaskTitle = task.Title,
            UserId = log.UserId,
            UserFullName = users.TryGetValue(log.UserId, out var user) ? user.FullName : string.Empty,
            WorkDate = log.WorkDate,
            HoursSpent = log.HoursSpent,
            Description = log.Description,
            CompletionPercentage = log.CompletionPercentage,
            ApprovalStatus = log.ApprovalStatus,
            ApprovedByUserId = log.ApprovedByUserId,
            ApprovedByName = log.ApprovedByUserId.HasValue && users.TryGetValue(log.ApprovedByUserId.Value, out var approver)
                ? approver.FullName
                : null,
            ApprovedAt = log.ApprovedAt,
            RejectionReason = log.RejectionReason,
            CreatedAt = log.CreatedAt
        };
    }
}
