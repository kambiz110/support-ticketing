using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Requests;
using SolutionPro.Domain.Tasks;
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
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        var logs = _db.WorkLogs.AsNoTracking();

        if (query.OnlyMine)
        {
            logs = logs.Where(w => w.UserId == CurrentUserId);
        }
        else if (!scope.All)
        {
            // Supervisors still see logs of their active team members through scope.UserIds;
            // experts only ever see their own logs, even on a request they are assigned to.
            logs = scope.ApplyLogScope(logs);
        }

        if (query.WorkTaskId.HasValue)
        {
            logs = logs.Where(w => w.WorkTaskId == query.WorkTaskId.Value);
        }

        if (query.ServiceRequestId.HasValue)
        {
            logs = logs.Where(w => w.WorkTask.RelatedRequestId == query.ServiceRequestId.Value);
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
                TaskNumber = w.WorkTask.TaskNumber,
                TaskTitle = w.WorkTask.Title,
                ServiceRequestId = w.WorkTask.RelatedRequestId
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
                ServiceRequestId = p.ServiceRequestId,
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
        WorkTask task;
        ServiceRequest? serviceRequest = null;

        if (request.ServiceRequestId.HasValue)
        {
            serviceRequest = await _db.ServiceRequests
                .Include(r => r.Assignments)
                .FirstOrDefaultAsync(r => r.Id == request.ServiceRequestId.Value, cancellationToken)
                ?? throw new NotFoundException("درخواست خدمت", request.ServiceRequestId.Value);

            if (serviceRequest.Status is ServiceRequestStatus.Closed or ServiceRequestStatus.Rejected)
            {
                throw new DomainException("برای درخواست بسته یا ردشده نمی‌توان عملکرد ثبت کرد.");
            }

            task = await FindRequestTaskAsync(serviceRequest.Id, cancellationToken);
            await EnsureCanLogForRequestAsync(serviceRequest, task, cancellationToken);
        }
        else
        {
            task = await _db.WorkTasks
                .Include(t => t.Assignments)
                .FirstOrDefaultAsync(t => t.Id == request.WorkTaskId, cancellationToken)
                ?? throw new NotFoundException("وظیفه", request.WorkTaskId);

            var isAssigned = task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId);

            if (!isAssigned && !CanApprove)
            {
                throw new ForbiddenAccessException(
                    "ثبت کارکرد تنها برای مسئولان وظیفه مجاز است.");
            }

            if (!isAssigned)
            {
                var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
                if (!scope.AllowsTask(task, CurrentUserId))
                {
                    throw new ForbiddenAccessException(
                        "ثبت کارکرد برای این وظیفه خارج از محدوده دسترسی شما مجاز نیست.");
                }
            }
        }

        if (task.Status == WorkTaskStatus.OnHold)
        {
            throw new DomainException(
                "وظیفه در انتظار بررسی سرپرست یا مدیر است؛ تا بازگشت به جریان کار ثبت کارکرد ممکن نیست.");
        }

        // A report made against the task itself still belongs to its request; load the request so
        // both entry points keep it in step.
        if (serviceRequest is null && task.RelatedRequestId.HasValue)
        {
            serviceRequest = await _db.ServiceRequests
                .Include(r => r.Assignments)
                .FirstOrDefaultAsync(r => r.Id == task.RelatedRequestId.Value, cancellationToken);
        }

        if (task.Status is WorkTaskStatus.Cancelled or WorkTaskStatus.Verified or WorkTaskStatus.Completed)
        {
            throw new DomainException("برای وظیفه لغوشده، تکمیل‌شده یا تأییدشده نمی‌توان کارکرد ثبت کرد.");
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

        // The first real work report starts the task and moves the linked request forward.
        task.StartByRequest();

        if (serviceRequest is not null &&
            serviceRequest.Status is not (ServiceRequestStatus.Closed or ServiceRequestStatus.Rejected))
        {
            var fromStatus = serviceRequest.Status;

            await AcceptAndStartRequestAsync(serviceRequest, now, cancellationToken);

            _db.RequestHistories.Add(new RequestHistory
            {
                ServiceRequestId = serviceRequest.Id,
                Action = HistoryAction.WorkLogged,
                FromStatus = fromStatus,
                ToStatus = serviceRequest.Status,
                PerformedByUserId = CurrentUserId,
                Note = ComposeWorkLogNote(request.HoursSpent, request.Description),
                CreatedAt = now
            });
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

        if (log.UserId != CurrentUserId)
        {
            var task = await _db.WorkTasks
                .AsNoTracking()
                .Include(t => t.Assignments)
                .FirstOrDefaultAsync(t => t.Id == log.WorkTaskId, cancellationToken);
            if (task is not null)
            {
                await EnsureReviewScopeAsync(task, log.UserId, cancellationToken);
            }
        }

        var taskStatus = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Id == log.WorkTaskId)
            .Select(t => (WorkTaskStatus?)t.Status)
            .FirstOrDefaultAsync(cancellationToken);
        if (taskStatus == WorkTaskStatus.OnHold)
        {
            throw new DomainException(
                "وظیفه در انتظار بررسی سرپرست یا مدیر است؛ تا بازگشت به جریان کار ویرایش گزارش ممکن نیست.");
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

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == log.WorkTaskId, cancellationToken);
        if (task is not null)
        {
            await EnsureReviewScopeAsync(task, log.UserId, cancellationToken);
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        log.Approve(CurrentUserId, now);
        await _db.SaveChangesAsync(cancellationToken);

        if (task is not null && task.RelatedRequestId.HasValue)
        {
            await AddRequestHistoryAsync(
                task.RelatedRequestId.Value,
                HistoryAction.WorkLogApproved,
                $"تأیید {log.HoursSpent:0.##} ساعت کارکرد",
                now,
                cancellationToken);
        }

        // Approved progress is the authoritative completion percentage of the task. On a shared task it is
        // the average of each active assignee's latest approved percentage, so one expert finishing their
        // part no longer overwrites the progress reported by the others.
        await RecalculateCompletionAsync(log.WorkTaskId, cancellationToken);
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

        var task = await _db.WorkTasks
            .AsNoTracking()
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == log.WorkTaskId, cancellationToken);
        if (task is not null)
        {
            await EnsureReviewScopeAsync(task, log.UserId, cancellationToken);
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        log.Reject(CurrentUserId, request.Reason, now);

        if (task?.RelatedRequestId.HasValue == true)
        {
            await AddRequestHistoryAsync(
                task.RelatedRequestId.Value,
                HistoryAction.WorkLogRejected,
                $"رد {log.HoursSpent:0.##} ساعت کارکرد: {request.Reason}",
                now,
                cancellationToken);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildDtoAsync(log.Id, cancellationToken);
    }

    public async Task<TaskEffortSummaryDto> GetTaskSummaryAsync(Guid workTaskId, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .AsNoTracking()
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == workTaskId, cancellationToken)
            ?? throw new NotFoundException("وظیفه", workTaskId);

        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        if (!scope.AllowsTask(task, CurrentUserId))
        {
            throw new ForbiddenAccessException("دسترسی به این وظیفه مجاز نیست.");
        }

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

    /// <summary>
    /// The request itself has no work-log column: performance is recorded on the task created when the
    /// request is referred. Reuse the newest non-cancelled task so one request keeps a single ledger.
    /// </summary>
    private async Task<WorkTask> FindRequestTaskAsync(Guid serviceRequestId, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .Where(t => t.RelatedRequestId == serviceRequestId && t.Status != WorkTaskStatus.Cancelled)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            throw new DomainException("برای این درخواست وظیفه‌ای ثبت نشده و امکان ثبت عملکرد وجود ندارد.");
        }

        return task;
    }

    private async Task EnsureCanLogForRequestAsync(
        ServiceRequest request,
        WorkTask task,
        CancellationToken cancellationToken)
    {
        if (CanApprove)
        {
            var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
            if (scope.All || scope.AllowsRequest(request, CurrentUserId))
            {
                return;
            }

            throw new ForbiddenAccessException("ثبت عملکرد برای این درخواست خارج از محدوده دسترسی شما مجاز نیست.");
        }

        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        if (current?.AssignedToUserId == CurrentUserId)
        {
            return;
        }

        // A direct task assignment outside the request referral still counts as a legitimate worker.
        if (task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId))
        {
            return;
        }

        throw new ForbiddenAccessException("ثبت عملکرد برای این درخواست تنها برای مسئولان آن مجاز است.");
    }

    /// <summary>
    /// A work report proves the assignee started the work: the referral is accepted for its owner and
    /// the request moves to InProgress, keeping the request in step with the reported work.
    /// </summary>
    private async Task AcceptAndStartRequestAsync(
        ServiceRequest request,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        var isTeamMember = current is not null &&
                           !current.AssignedToUserId.HasValue &&
                           current.AssignedToTeamId.HasValue &&
                           await _db.TeamMembers.AnyAsync(
                               m => m.TeamId == current.AssignedToTeamId.Value &&
                                    m.UserId == CurrentUserId &&
                                    m.IsActive,
                               cancellationToken);
        var isOwner = current is not null &&
                      (current.AssignedToUserId == CurrentUserId || isTeamMember);

        if (isOwner && !current!.AcceptedAt.HasValue)
        {
            request.AcceptAssignment(CurrentUserId, isTeamMember, now);
        }

        if (request.Status is ServiceRequestStatus.Assigned or ServiceRequestStatus.Reopened)
        {
            request.TransitionTo(ServiceRequestStatus.InProgress, CurrentUserId, now);
        }
    }

    private static string ComposeWorkLogNote(decimal hours, string description)
    {
        var note = $"ثبت {hours:0.##} ساعت کارکرد: {description.Trim()}";
        return note.Length <= 2000 ? note : note[..2000];
    }

    private async Task AddRequestHistoryAsync(
        Guid serviceRequestId,
        HistoryAction action,
        string note,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var status = await _db.ServiceRequests
            .AsNoTracking()
            .Where(r => r.Id == serviceRequestId)
            .Select(r => (ServiceRequestStatus?)r.Status)
            .FirstOrDefaultAsync(cancellationToken);

        _db.RequestHistories.Add(new RequestHistory
        {
            ServiceRequestId = serviceRequestId,
            Action = action,
            FromStatus = status,
            ToStatus = status,
            PerformedByUserId = CurrentUserId,
            Note = note.Length <= 2000 ? note : note[..2000],
            CreatedAt = now
        });
    }

    private void EnsureApprover()
    {
        if (!CanApprove)
        {
            throw new ForbiddenAccessException("تأیید یا رد گزارش کارکرد تنها برای مدیر یا سرپرست مجاز است.");
        }
    }

    private async Task EnsureReviewScopeAsync(WorkTask task, Guid logUserId, CancellationToken cancellationToken)
    {
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        if (scope.All || scope.UserIds.Contains(logUserId) || scope.AllowsTask(task, CurrentUserId))
        {
            return;
        }

        throw new ForbiddenAccessException("بررسی گزارش کارکرد این وظیفه خارج از محدوده دسترسی شما مجاز نیست.");
    }

    /// <summary>
    /// Sets the task completion from approved reports: every active assignee's latest approved percentage
    /// counts once and the task shows their average.
    /// </summary>
    private async Task RecalculateCompletionAsync(Guid workTaskId, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks.FirstOrDefaultAsync(t => t.Id == workTaskId, cancellationToken);
        if (task is null || task.Status is WorkTaskStatus.Cancelled or WorkTaskStatus.Verified)
        {
            return;
        }

        var activeAssigneeIds = await _db.TaskAssignments
            .AsNoTracking()
            .Where(a => a.WorkTaskId == workTaskId && a.IsActive)
            .Select(a => a.UserId)
            .ToListAsync(cancellationToken);

        var approved = await _db.WorkLogs
            .AsNoTracking()
            .Where(w => w.WorkTaskId == workTaskId &&
                        w.ApprovalStatus == WorkLogApprovalStatus.Approved &&
                        w.CompletionPercentage != null)
            .Select(w => new { w.UserId, w.CompletionPercentage, w.WorkDate, w.CreatedAt })
            .ToListAsync(cancellationToken);

        if (activeAssigneeIds.Count > 0)
        {
            approved = approved.Where(w => activeAssigneeIds.Contains(w.UserId)).ToList();
        }

        var latestPerAssignee = approved
            .GroupBy(w => w.UserId)
            .Select(group => group
                .OrderByDescending(w => w.WorkDate)
                .ThenByDescending(w => w.CreatedAt)
                .First().CompletionPercentage!.Value)
            .ToList();

        if (latestPerAssignee.Count == 0)
        {
            return;
        }

        task.SetCompletionPercentage((int)Math.Round(latestPerAssignee.Average(), MidpointRounding.AwayFromZero));
    }

    private async Task<WorkLogDto> BuildDtoAsync(Guid id, CancellationToken cancellationToken)
    {
        var log = await _db.WorkLogs
            .AsNoTracking()
            .FirstAsync(w => w.Id == id, cancellationToken);

        var task = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Id == log.WorkTaskId)
            .Select(t => new { t.TaskNumber, t.Title, t.RelatedRequestId })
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
            ServiceRequestId = task.RelatedRequestId,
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
