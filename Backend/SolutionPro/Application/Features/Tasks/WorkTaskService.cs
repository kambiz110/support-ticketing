using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Tasks;
using SolutionPro.Domain.WorkLogs;

namespace SolutionPro.Application.Features.Tasks;

public class WorkTaskService : IWorkTaskService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public WorkTaskService(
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

    private bool CanManage =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager) ||
        _currentUser.IsInRole(AppRoles.ITSupervisor);

    public async Task<PagedResult<WorkTaskListItemDto>> GetListAsync(
        WorkTaskQuery query,
        CancellationToken cancellationToken)
    {
        // Row-level scope mirrors reports/dashboard: managers see all tasks, supervisors see their
        // active groups, experts see only tasks assigned directly to them or created by them, and
        // other accounts see their own work.
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        var tasks = scope.ApplyTaskScope(_db.WorkTasks.AsNoTracking(), CurrentUserId);

        if (query.AssignedToMe)
        {
            tasks = tasks.Where(t => t.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId));
        }

        if (query.Status.HasValue)
        {
            tasks = tasks.Where(t => t.Status == query.Status.Value);
        }

        if (query.Priority.HasValue)
        {
            tasks = tasks.Where(t => t.Priority == query.Priority.Value);
        }

        if (query.TeamId.HasValue)
        {
            tasks = tasks.Where(t => t.TeamId == query.TeamId.Value);
        }

        if (query.RelatedRequestId.HasValue)
        {
            tasks = tasks.Where(t => t.RelatedRequestId == query.RelatedRequestId.Value);
        }

        if (query.OverdueOnly)
        {
            var overdueCutoff = _timeProvider.GetUtcNow().UtcDateTime.Date;
            tasks = tasks.Where(t => t.DueDate.Date < overdueCutoff &&
                                     t.Status != WorkTaskStatus.Completed &&
                                     t.Status != WorkTaskStatus.Verified &&
                                     t.Status != WorkTaskStatus.Cancelled);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            tasks = tasks.Where(t => t.Title.Contains(search) || t.TaskNumber.Contains(search));
        }

        var totalCount = await tasks.CountAsync(cancellationToken);

        var page = await tasks
            .OrderByDescending(t => t.Priority)
            .ThenBy(t => t.DueDate)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(t => new
            {
                t.Id,
                t.TaskNumber,
                t.Title,
                t.Status,
                t.Priority,
                t.StartDate,
                t.DueDate,
                t.EstimatedHours,
                t.CompletionPercentage,
                t.TeamId,
                TeamName = t.TeamId == null
                    ? string.Empty
                    : _db.Teams.Where(x => x.Id == t.TeamId).Select(x => x.Name).FirstOrDefault() ?? string.Empty,
                t.RelatedRequestId,
                RelatedRequestNumber = t.RelatedRequestId == null
                    ? null
                    : _db.ServiceRequests.Where(r => r.Id == t.RelatedRequestId).Select(r => r.RequestNumber).FirstOrDefault(),
                EffortHours = _db.WorkLogs
                    .Where(w => w.WorkTaskId == t.Id && w.ApprovalStatus == WorkLogApprovalStatus.Approved)
                    .Sum(w => (decimal?)w.HoursSpent) ?? 0m,
                AssigneeIds = t.Assignments.Where(a => a.IsActive).Select(a => a.UserId).ToList()
            })
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            page.SelectMany(p => p.AssigneeIds).Distinct().ToList(),
            cancellationToken);

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;

        var items = page.Select(p => new WorkTaskListItemDto
        {
            Id = p.Id,
            TaskNumber = p.TaskNumber,
            Title = p.Title,
            Status = p.Status,
            Priority = p.Priority,
            StartDate = p.StartDate,
            DueDate = p.DueDate,
            EstimatedHours = p.EstimatedHours,
            EffortConsumedHours = p.EffortHours,
            EffortProgressPercent = CalculateEffortProgress(p.EffortHours, p.EstimatedHours),
            CompletionPercentage = p.CompletionPercentage,
            TeamId = p.TeamId,
            TeamName = p.TeamName,
            RelatedRequestId = p.RelatedRequestId,
            RelatedRequestNumber = p.RelatedRequestNumber,
            AssigneeNames = p.AssigneeIds
                .Where(users.ContainsKey)
                .Select(id => users[id].FullName)
                .ToList(),
            IsOverdue = p.DueDate.Date < today &&
                        p.Status is not (WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled)
        }).ToList();

        return new PagedResult<WorkTaskListItemDto>
        {
            Items = items,
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<WorkTaskDetailDto> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .AsNoTracking()
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        await EnsureCanViewAsync(task, cancellationToken);

        return await BuildDetailAsync(task, cancellationToken);
    }

    private async Task<WorkTaskDetailDto> BuildDetailAsync(WorkTask task, CancellationToken cancellationToken)
    {
        var id = task.Id;
        var approvedHours = await _db.WorkLogs
            .Where(w => w.WorkTaskId == id && w.ApprovalStatus == WorkLogApprovalStatus.Approved)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        var pendingHours = await _db.WorkLogs
            .Where(w => w.WorkTaskId == id && w.ApprovalStatus == WorkLogApprovalStatus.Pending)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        var users = await _users.GetByIdsAsync(
            task.Assignments.Select(a => a.UserId).Append(task.CreatedByUserId).Distinct().ToList(),
            cancellationToken);

        var teamName = task.TeamId.HasValue
            ? await _db.Teams.Where(t => t.Id == task.TeamId).Select(t => t.Name).FirstOrDefaultAsync(cancellationToken)
            : null;

        var requestNumber = task.RelatedRequestId.HasValue
            ? await _db.ServiceRequests.Where(r => r.Id == task.RelatedRequestId).Select(r => r.RequestNumber)
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;

        var assigneeProgress = await BuildAssigneeProgressAsync(task.Assignments, users, id, cancellationToken);

        return new WorkTaskDetailDto
        {
            Id = task.Id,
            TaskNumber = task.TaskNumber,
            Title = task.Title,
            Description = task.Description,
            Status = task.Status,
            Priority = task.Priority,
            StartDate = task.StartDate,
            DueDate = task.DueDate,
            EstimatedHours = task.EstimatedHours,
            EffortConsumedHours = approvedHours,
            EffortProgressPercent = CalculateEffortProgress(approvedHours, task.EstimatedHours),
            CompletionPercentage = task.CompletionPercentage,
            TeamId = task.TeamId,
            TeamName = teamName ?? string.Empty,
            RelatedRequestId = task.RelatedRequestId,
            RelatedRequestNumber = requestNumber,
            CreatedByUserId = task.CreatedByUserId,
            CreatedByName = users.TryGetValue(task.CreatedByUserId, out var creator) ? creator.FullName : string.Empty,
            ParentTaskId = task.ParentTaskId,
            PendingHours = pendingHours,
            IsOverdue = task.DueDate.Date < today &&
                        task.Status is not (WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled),
            AssigneeNames = task.Assignments.Where(a => a.IsActive)
                .Where(a => users.ContainsKey(a.UserId))
                .Select(a => users[a.UserId].FullName)
                .ToList(),
            Assignments = task.Assignments.Select(a => new TaskAssignmentDto
            {
                Id = a.Id,
                UserId = a.UserId,
                UserFullName = users.TryGetValue(a.UserId, out var user) ? user.FullName : string.Empty,
                ResponsibilityType = a.ResponsibilityType,
                IsActive = a.IsActive,
                AssignedAt = a.AssignedAt
            }).ToList(),
            AssigneeProgress = assigneeProgress,
            SubTaskIds = await _db.WorkTasks.AsNoTracking()
                .Where(t => t.ParentTaskId == task.Id)
                .Select(t => t.Id)
                .ToListAsync(cancellationToken)
        };
    }

    public async Task<WorkTaskDetailDto> CreateAsync(CreateWorkTaskRequest request, CancellationToken cancellationToken)
    {
        if (!CanManage)
        {
            throw new ForbiddenAccessException("ایجاد وظیفه تنها برای رئیس اداره، سرپرست یا مدیر سامانه مجاز است.");
        }

        var scope = await ResolveScopeAsync(cancellationToken);
        if (!scope.All &&
            ((request.TeamId.HasValue && !scope.TeamIds.Contains(request.TeamId.Value)) ||
             request.AssigneeIds.Any(id => !scope.UserIds.Contains(id))))
        {
            throw new ForbiddenAccessException("ایجاد وظیفه برای گروه یا کاربران خارج از محدوده دسترسی شما مجاز نیست.");
        }

        if (request.RelatedRequestId.HasValue)
        {
            var requestExists = await _db.ServiceRequests
                .AnyAsync(r => r.Id == request.RelatedRequestId.Value, cancellationToken);
            if (!requestExists)
            {
                throw new NotFoundException("درخواست خدمت", request.RelatedRequestId.Value);
            }
        }

        if (request.TeamId.HasValue)
        {
            var teamExists = await _db.Teams.AnyAsync(t => t.Id == request.TeamId.Value, cancellationToken);
            if (!teamExists)
            {
                throw new NotFoundException("گروه تخصصی", request.TeamId.Value);
            }
        }

        await EnsureAssigneesExistAsync(request.AssigneeIds, cancellationToken);

        if (request.ParentTaskId.HasValue)
        {
            await EnsureNoParentCycleAsync(null, request.ParentTaskId.Value, cancellationToken);
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var task = WorkTask.Create(
            await NextTaskNumberAsync(now, cancellationToken),
            request.Title,
            request.Description,
            CurrentUserId,
            request.TeamId,
            request.RelatedRequestId,
            request.StartDate,
            request.DueDate,
            request.EstimatedHours,
            request.Priority);

        if (request.ParentTaskId.HasValue)
        {
            task.SetParent(request.ParentTaskId);
        }

        foreach (var userId in request.AssigneeIds.Distinct())
        {
            task.AssignUser(userId, CurrentUserId, ResponsibilityType.Owner, now);
        }

        _db.WorkTasks.Add(task);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTask> BuildForRequestReferralAsync(
        Guid relatedRequestId,
        string title,
        string? description,
        Guid? teamId,
        Guid? assigneeUserId,
        DateTime startDate,
        DateTime dueDate,
        decimal estimatedHours,
        Priority priority,
        CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var safeTitle = title.Length > 200 ? title[..200] : title;

        var task = WorkTask.Create(
            await NextTaskNumberAsync(now, cancellationToken),
            safeTitle,
            description,
            CurrentUserId,
            teamId,
            relatedRequestId,
            startDate,
            dueDate,
            estimatedHours,
            priority);

        if (assigneeUserId.HasValue)
        {
            task.AssignUser(assigneeUserId.Value, CurrentUserId, ResponsibilityType.Owner, now);
        }
        else
        {
            // A team referral without a named expert is still an assigned piece of work; without this
            // the task would stay Draft and no team member could record progress against it.
            task.EnsureAssigned();
        }

        return task;
    }

    public async Task<WorkTaskDetailDto> UpdateAsync(
        Guid id,
        UpdateWorkTaskRequest request,
        CancellationToken cancellationToken)
    {
        if (!CanManage)
        {
            throw new ForbiddenAccessException("ویرایش وظیفه تنها برای مدیر یا سرپرست مجاز است.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        var scope = await EnsureCanViewAsync(task, cancellationToken);
        if (!scope.All && request.TeamId.HasValue && !scope.TeamIds.Contains(request.TeamId.Value))
        {
            throw new ForbiddenAccessException("ویرایش وظیفه به مقصد خارج از گروه‌های شما مجاز نیست.");
        }

        if (request.TeamId.HasValue)
        {
            var teamExists = await _db.Teams.AnyAsync(t => t.Id == request.TeamId.Value, cancellationToken);
            if (!teamExists)
            {
                throw new NotFoundException("گروه تخصصی", request.TeamId.Value);
            }
        }

        task.UpdateDetails(
            request.Title,
            request.Description,
            request.TeamId,
            request.StartDate,
            request.DueDate,
            request.EstimatedHours,
            request.Priority);

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> AssignAsync(
        Guid id,
        AssignWorkTaskRequest request,
        CancellationToken cancellationToken)
    {
        if (!CanManage)
        {
            throw new ForbiddenAccessException("تخصیص وظیفه تنها برای مدیر یا سرپرست مجاز است.");
        }

        if (request.UserIds.Count == 0)
        {
            throw new DomainException("حداقل یک مسئول باید انتخاب شود.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        var scope = await EnsureCanViewAsync(task, cancellationToken);
        if (!scope.All && request.UserIds.Any(id => !scope.UserIds.Contains(id)))
        {
            throw new ForbiddenAccessException("تخصیص وظیفه به کاربران خارج از محدوده دسترسی شما مجاز نیست.");
        }

        await EnsureAssigneesExistAsync(request.UserIds, cancellationToken);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        foreach (var userId in request.UserIds.Distinct())
        {
            task.AssignUser(userId, CurrentUserId, request.ResponsibilityType, now);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> RemoveAssignmentAsync(
        Guid id,
        Guid assignmentId,
        CancellationToken cancellationToken)
    {
        if (!CanManage)
        {
            throw new ForbiddenAccessException("حذف تخصیص وظیفه تنها برای مدیر یا سرپرست مجاز است.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        await EnsureCanViewAsync(task, cancellationToken);
        task.RemoveAssignment(assignmentId);
        await _db.SaveChangesAsync(cancellationToken);

        // Deactivating the last in-scope assignment may remove the task from the supervisor's list,
        // but this write already succeeded; return its current state instead of failing with 403.
        return await BuildDetailAsync(task, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> ChangeStatusAsync(
        Guid id,
        ChangeWorkTaskStatusRequest request,
        CancellationToken cancellationToken)
    {
        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        if (CanManage)
        {
            await EnsureCanViewAsync(task, cancellationToken);
        }

        // Experts may move their own tasks forward; only managers may verify or cancel.
        var isAssignedWorker = task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId);
        var managerOnlyTarget = request.TargetStatus is WorkTaskStatus.Verified or WorkTaskStatus.Cancelled;

        if (!CanManage && (!isAssignedWorker || managerOnlyTarget))
        {
            throw new ForbiddenAccessException("تغییر وضعیت این وظیفه مجاز نیست.");
        }

        // OnHold is used for "return to higher level"; it must never be an unexplained status change.
        if (request.TargetStatus == WorkTaskStatus.OnHold && string.IsNullOrWhiteSpace(request.Reason))
        {
            throw new DomainException("ثبت دلیل برای عودت به رده بالاتر الزامی است.");
        }

        task.ChangeStatus(request.TargetStatus);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> SetProgressAsync(
        Guid id,
        SetTaskProgressRequest request,
        CancellationToken cancellationToken)
    {
        // On a shared task the overall percentage is a management figure derived from approved reports.
        // Each assignee reports their own progress through work logs instead of overwriting the shared value.
        if (!CanManage)
        {
            throw new ForbiddenAccessException("ثبت درصد پیشرفت وظیفه تنها برای مدیر یا سرپرست مجاز است.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        await EnsureCanViewAsync(task, cancellationToken);

        task.SetCompletionPercentage(request.Percentage);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    private Task<DataScope> ResolveScopeAsync(CancellationToken cancellationToken) =>
        DataScope.ResolveAsync(_db, _currentUser, cancellationToken);

    private async Task<DataScope> EnsureCanViewAsync(WorkTask task, CancellationToken cancellationToken)
    {
        var scope = await ResolveScopeAsync(cancellationToken);
        if (!scope.AllowsTask(task, CurrentUserId))
        {
            throw new ForbiddenAccessException("دسترسی به این وظیفه مجاز نیست.");
        }

        return scope;
    }

    /// <summary>
    /// Summarises each active assignee's effort and latest approved progress on the task. Keeping the
    /// per-person numbers on the server means an assignee, the team supervisor and the IT manager all
    /// see the same breakdown instead of only the last reported percentage.
    /// </summary>
    private async Task<IReadOnlyList<TaskAssigneeProgressDto>> BuildAssigneeProgressAsync(
        ICollection<TaskAssignment> assignments,
        IReadOnlyDictionary<Guid, UserSummaryDto> users,
        Guid taskId,
        CancellationToken cancellationToken)
    {
        var activeAssignments = assignments.Where(a => a.IsActive).ToList();
        if (activeAssignments.Count == 0)
        {
            return Array.Empty<TaskAssigneeProgressDto>();
        }

        var logs = await _db.WorkLogs
            .AsNoTracking()
            .Where(w => w.WorkTaskId == taskId)
            .Select(w => new
            {
                w.UserId,
                w.HoursSpent,
                w.ApprovalStatus,
                w.CompletionPercentage,
                w.WorkDate,
                w.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return activeAssignments
            .Select(assignment =>
            {
                var mine = logs.Where(l => l.UserId == assignment.UserId).ToList();
                var counted = mine.Where(l => l.ApprovalStatus != WorkLogApprovalStatus.Rejected).ToList();
                var latestPercentage = mine
                    .Where(l => l.ApprovalStatus == WorkLogApprovalStatus.Approved && l.CompletionPercentage.HasValue)
                    .OrderByDescending(l => l.WorkDate)
                    .ThenByDescending(l => l.CreatedAt)
                    .Select(l => l.CompletionPercentage)
                    .FirstOrDefault();

                return new TaskAssigneeProgressDto
                {
                    UserId = assignment.UserId,
                    UserFullName = users.TryGetValue(assignment.UserId, out var assignee) ? assignee.FullName : string.Empty,
                    ResponsibilityType = assignment.ResponsibilityType,
                    ApprovedHours = mine.Where(l => l.ApprovalStatus == WorkLogApprovalStatus.Approved).Sum(l => l.HoursSpent),
                    PendingHours = mine.Where(l => l.ApprovalStatus == WorkLogApprovalStatus.Pending).Sum(l => l.HoursSpent),
                    LogCount = counted.Count,
                    LatestCompletionPercentage = latestPercentage,
                    LastWorkDate = counted.Count == 0 ? null : counted.Max(l => l.WorkDate)
                };
            })
            .OrderByDescending(p => p.ApprovedHours)
            .ThenByDescending(p => p.PendingHours)
            .ToList();
    }

    private async Task EnsureAssigneesExistAsync(IReadOnlyList<Guid> userIds, CancellationToken cancellationToken)
    {
        if (userIds.Count == 0)
        {
            return;
        }

        var users = await _users.GetByIdsAsync(userIds.Distinct().ToList(), cancellationToken);
        var missing = userIds.Distinct().Where(id => !users.ContainsKey(id)).ToList();
        if (missing.Count > 0)
        {
            throw new DomainException($"کاربر با شناسه «{missing[0]}» یافت نشد.");
        }
    }

    private async Task EnsureNoParentCycleAsync(Guid? taskId, Guid parentTaskId, CancellationToken cancellationToken)
    {
        var cursor = (Guid?)parentTaskId;
        var depth = 0;

        while (cursor.HasValue)
        {
            if (taskId.HasValue && cursor.Value == taskId.Value)
            {
                throw new DomainException("ایجاد حلقه در وظایف زیرمجموعه مجاز نیست.");
            }

            if (++depth > 50)
            {
                throw new DomainException("عمق سلسله‌مراتب وظایف بیش از حد مجاز است.");
            }

            cursor = await _db.WorkTasks
                .AsNoTracking()
                .Where(t => t.Id == cursor.Value)
                .Select(t => t.ParentTaskId)
                .FirstOrDefaultAsync(cancellationToken);
        }
    }

    private async Task<string> NextTaskNumberAsync(DateTime now, CancellationToken cancellationToken)
    {
        var prefix = $"TK-{now.Year}-";
        var last = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.TaskNumber.StartsWith(prefix))
            .OrderByDescending(t => t.TaskNumber)
            .Select(t => t.TaskNumber)
            .FirstOrDefaultAsync(cancellationToken);

        var next = 1;
        if (last is not null && int.TryParse(last[prefix.Length..], out var parsed))
        {
            next = parsed + 1;
        }

        return $"{prefix}{next:D5}";
    }

    /// <summary>
    /// Effort progress is hours consumed against the estimate; it is never the reported completion.
    /// Undefined when no estimate exists (avoids divide-by-zero).
    /// </summary>
    private static decimal? CalculateEffortProgress(decimal consumedHours, decimal estimatedHours) =>
        estimatedHours <= 0 ? null : Math.Round(consumedHours / estimatedHours * 100m, 1);
}
