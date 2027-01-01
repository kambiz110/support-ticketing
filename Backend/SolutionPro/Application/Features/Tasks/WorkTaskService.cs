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

    private bool IsRequestReviewer =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager);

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

        var history = await _db.TaskHistories
            .AsNoTracking()
            .Where(h => h.WorkTaskId == id)
            .OrderByDescending(h => h.CreatedAt)
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            task.Assignments.Select(a => a.UserId)
                .Append(task.CreatedByUserId)
                .Concat(history.Select(h => h.PerformedByUserId))
                .Distinct()
                .ToList(),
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

        var historyDtos = history.Select(h => new TaskHistoryDto
        {
            Id = h.Id,
            Action = h.Action,
            FromStatus = h.FromStatus,
            ToStatus = h.ToStatus,
            PerformedByUserId = h.PerformedByUserId,
            PerformedByName = users.TryGetValue(h.PerformedByUserId, out var performer) ? performer.FullName : string.Empty,
            Note = h.Note,
            CreatedAt = h.CreatedAt
        }).ToList();

        var returnInfo = task.Status == WorkTaskStatus.OnHold
            ? historyDtos.FirstOrDefault(h => h.Action == TaskHistoryAction.ReturnedToHigher)
            : null;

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
            ReturnInfo = returnInfo,
            History = historyDtos,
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
        var distinctUserIds = request.UserIds.Distinct().ToList();
        foreach (var userId in distinctUserIds)
        {
            task.AssignUser(userId, CurrentUserId, request.ResponsibilityType, now);
        }

        var assignedUsers = await _users.GetByIdsAsync(distinctUserIds, cancellationToken);
        foreach (var userId in distinctUserIds)
        {
            _db.TaskHistories.Add(new TaskHistory
            {
                WorkTaskId = task.Id,
                Action = TaskHistoryAction.AssignmentAdded,
                FromStatus = task.Status,
                ToStatus = task.Status,
                PerformedByUserId = CurrentUserId,
                Note = assignedUsers.TryGetValue(userId, out var assigned)
                    ? $"افزودن مسئول: {assigned.FullName}"
                    : "افزودن مسئول جدید",
                CreatedAt = now
            });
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
        var removed = task.Assignments.FirstOrDefault(a => a.Id == assignmentId);
        task.RemoveAssignment(assignmentId);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        string note = "حذف تخصیص مسئول";
        if (removed is not null)
        {
            var removedUsers = await _users.GetByIdsAsync(new[] { removed.UserId }, cancellationToken);
            if (removedUsers.TryGetValue(removed.UserId, out var removedSummary))
            {
                note = $"حذف تخصیص: {removedSummary.FullName}";
            }
        }

        _db.TaskHistories.Add(new TaskHistory
        {
            WorkTaskId = task.Id,
            Action = TaskHistoryAction.AssignmentRemoved,
            FromStatus = task.Status,
            ToStatus = task.Status,
            PerformedByUserId = CurrentUserId,
            Note = note,
            CreatedAt = now
        });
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
        // OnHold always means "returned to a higher level": route it through the full workflow so
        // the reason and the actor are recorded and the linked request stays in step.
        if (request.TargetStatus == WorkTaskStatus.OnHold)
        {
            return await ReturnToHigherLevelAsync(
                id,
                new ReturnTaskRequest { Reason = request.Reason ?? string.Empty },
                cancellationToken);
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        // Leaving OnHold is a review decision: route it through resume so the active-assignee check
        // and the linked request stay in step, whichever endpoint the client calls.
        if (task.Status == WorkTaskStatus.OnHold && request.TargetStatus == WorkTaskStatus.InProgress)
        {
            return await ResumeAsync(id, new ResumeTaskRequest { Note = request.Reason }, cancellationToken);
        }

        if (CanManage)
        {
            await EnsureCanViewAsync(task, cancellationToken);
        }

        // Experts may move their own tasks forward; only managers may verify or cancel. A task that
        // is waiting for higher-level review is frozen for assignees until the reviewer decides.
        var isAssignedWorker = task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId);
        var managerOnlyTarget = request.TargetStatus is WorkTaskStatus.Verified or WorkTaskStatus.Cancelled;

        if (!CanManage && (!isAssignedWorker || managerOnlyTarget))
        {
            throw new ForbiddenAccessException("تغییر وضعیت این وظیفه مجاز نیست.");
        }

        if (!CanManage && task.Status == WorkTaskStatus.OnHold)
        {
            throw new ForbiddenAccessException(
                "این وظیفه در انتظار بررسی سرپرست یا مدیر است؛ تا بازگشت به جریان کار امکان تغییر وضعیت ندارید.");
        }

        task.ChangeStatus(request.TargetStatus, CurrentUserId, _timeProvider.GetUtcNow().UtcDateTime, request.Reason);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> ReturnToHigherLevelAsync(
        Guid id,
        ReturnTaskRequest request,
        CancellationToken cancellationToken)
    {
        var reason = request.Reason?.Trim() ?? string.Empty;
        if (reason.Length == 0)
        {
            throw new DomainException("ثبت دلیل برای عودت به رده بالاتر الزامی است.");
        }

        if (reason.Length > 2000)
        {
            throw new DomainException("توضیح عودت نمی‌تواند بیش از ۲۰۰۰ نویسه باشد.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .Include(t => t.History)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        await EnsureCanViewAsync(task, cancellationToken);

        // A request referral marked with mandatory acceptance cannot be sent back from its task either.
        if (task.RelatedRequestId.HasValue && !IsRequestReviewer)
        {
            var mandatoryAcceptance = await _db.RequestAssignments.AnyAsync(
                a => a.ServiceRequestId == task.RelatedRequestId.Value &&
                     a.IsCurrent &&
                     a.IsMandatoryAcceptance,
                cancellationToken);
            if (mandatoryAcceptance)
            {
                throw new ForbiddenAccessException("این ارجاع با پذیرش اجباری ثبت شده است؛ عودت آن برای شما مجاز نیست.");
            }
        }

        // Any active assignee may send the shared task back; a manager or supervisor may do it too.
        var isActiveAssignee = task.Assignments.Any(a => a.IsActive && a.UserId == CurrentUserId);
        if (!CanManage && !isActiveAssignee)
        {
            throw new ForbiddenAccessException(
                "عودت وظیفه به رده بالاتر تنها برای مسئولان وظیفه یا مدیر/سرپرست مجاز است.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        task.ReturnToHigherLevel(CurrentUserId, reason, now);
        await HoldLinkedRequestAsync(task, reason, now, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    public async Task<WorkTaskDetailDto> ResumeAsync(
        Guid id,
        ResumeTaskRequest request,
        CancellationToken cancellationToken)
    {
        if (!CanManage)
        {
            throw new ForbiddenAccessException("بازگرداندن وظیفه به جریان کار تنها برای مدیر یا سرپرست مجاز است.");
        }

        var task = await _db.WorkTasks
            .Include(t => t.Assignments)
            .Include(t => t.History)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("وظیفه", id);

        await EnsureCanViewAsync(task, cancellationToken);

        if (!task.Assignments.Any(a => a.IsActive))
        {
            throw new DomainException("پیش از بازگرداندن وظیفه به جریان کار، حداقل یک مسئول فعال تعیین کنید.");
        }

        var note = request.Note?.Trim();
        if (note is { Length: > 2000 })
        {
            throw new DomainException("توضیح بازگشت به جریان کار نمی‌تواند بیش از ۲۰۰۰ نویسه باشد.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        task.ResumeFromHold(CurrentUserId, note, now);
        await ResumeLinkedRequestAsync(task, note, now, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(task.Id, cancellationToken);
    }

    /// <summary>Keeps a request-derived task in step when its request is returned to a higher level.</summary>
    private async Task HoldLinkedRequestAsync(WorkTask task, string reason, DateTime now, CancellationToken cancellationToken)
    {
        if (!task.RelatedRequestId.HasValue)
        {
            return;
        }

        var request = await _db.ServiceRequests
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == task.RelatedRequestId.Value, cancellationToken);
        if (request is null)
        {
            return;
        }

        if (ServiceRequest.GetAllowedTargets(request.Status).Contains(ServiceRequestStatus.OnHold))
        {
            request.TransitionTo(ServiceRequestStatus.OnHold, CurrentUserId, now, $"عودت وظیفه به رده بالاتر: {reason}");
        }
    }

    /// <summary>Keeps a request-derived task in step when its request resumes from a higher-level review.</summary>
    private async Task ResumeLinkedRequestAsync(WorkTask task, string? note, DateTime now, CancellationToken cancellationToken)
    {
        if (!task.RelatedRequestId.HasValue)
        {
            return;
        }

        var request = await _db.ServiceRequests
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == task.RelatedRequestId.Value, cancellationToken);
        if (request is null || request.Status != ServiceRequestStatus.OnHold)
        {
            return;
        }

        var historyNote = string.IsNullOrWhiteSpace(note)
            ? "بازگشت وظیفه به جریان کار"
            : $"بازگشت وظیفه به جریان کار: {note}";
        request.TransitionTo(ServiceRequestStatus.InProgress, CurrentUserId, now, historyNote);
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

        if (task.Status == WorkTaskStatus.OnHold)
        {
            throw new DomainException("وظیفه در انتظار بررسی سرپرست یا مدیر است؛ ابتدا آن را به جریان کار بازگردانید.");
        }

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
