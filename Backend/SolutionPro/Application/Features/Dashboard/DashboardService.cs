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

namespace SolutionPro.Application.Features.Dashboard;

public class DashboardService : IDashboardService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public DashboardService(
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

    private bool IsManager =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager);

    private Task<DataScope> ResolveScopeAsync(CancellationToken cancellationToken) =>
        DataScope.ResolveAsync(_db, _currentUser, cancellationToken);

    private static void EnsureUserFilterAllowed(Guid? userId, DataScope scope)
    {
        if (!userId.HasValue || scope.All)
        {
            return;
        }

        if (!scope.UserIds.Contains(userId.Value))
        {
            throw new ForbiddenAccessException("مشاهده گزارش کاربران خارج از محدوده دسترسی شما مجاز نیست.");
        }
    }

    public async Task<DashboardSummaryDto> GetSummaryAsync(CancellationToken cancellationToken)
    {
        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var scope = await ResolveScopeAsync(cancellationToken);

        var requests = scope.ApplyRequestScope(_db.ServiceRequests.AsNoTracking(), CurrentUserId);

        var newRequests = await requests.CountAsync(r => r.Status == ServiceRequestStatus.Submitted, cancellationToken);
        var awaitingReview = await requests.CountAsync(r => r.Status == ServiceRequestStatus.UnderReview, cancellationToken);
        var awaitingAssignment = await requests.CountAsync(r => r.Status == ServiceRequestStatus.Approved, cancellationToken);
        var inProgress = await requests.CountAsync(
            r => r.Status == ServiceRequestStatus.Assigned || r.Status == ServiceRequestStatus.InProgress ||
                 r.Status == ServiceRequestStatus.OnHold, cancellationToken);
        var overdueRequests = await requests.CountAsync(
            r => r.RequiredDate != null && r.RequiredDate < today &&
                 r.Status != ServiceRequestStatus.Closed && r.Status != ServiceRequestStatus.Rejected,
            cancellationToken);

        var myOpenRequests = await _db.ServiceRequests.AsNoTracking()
            .CountAsync(r => r.RequesterId == CurrentUserId && r.Status != ServiceRequestStatus.Closed &&
                             r.Status != ServiceRequestStatus.Rejected, cancellationToken);

        var recentRequests = await requests
            .OrderByDescending(r => r.RequestedAt)
            .Take(5)
            .Select(r => new RecentRequestItemDto
            {
                Id = r.Id,
                RequestNumber = r.RequestNumber,
                Subject = r.Subject,
                Status = r.Status,
                Priority = r.Priority,
                RequestedAt = r.RequestedAt
            })
            .ToListAsync(cancellationToken);

        var tasks = scope.ApplyTaskScope(_db.WorkTasks.AsNoTracking(), CurrentUserId);
        var activeTasks = await tasks.CountAsync(
            t => t.Status != WorkTaskStatus.Completed && t.Status != WorkTaskStatus.Verified &&
                 t.Status != WorkTaskStatus.Cancelled, cancellationToken);
        var completedTasks = await tasks.CountAsync(
            t => t.Status == WorkTaskStatus.Completed || t.Status == WorkTaskStatus.Verified, cancellationToken);

        var myTasks = _db.WorkTasks.AsNoTracking().Where(t => t.Assignments.Any(a =>
            a.IsActive && a.UserId == CurrentUserId));

        var myActiveTasks = await myTasks.CountAsync(
            t => t.Status != WorkTaskStatus.Completed && t.Status != WorkTaskStatus.Verified &&
                 t.Status != WorkTaskStatus.Cancelled, cancellationToken);
        var myOverdueTasks = await myTasks.CountAsync(
            t => t.DueDate < today && t.Status != WorkTaskStatus.Completed &&
                 t.Status != WorkTaskStatus.Verified && t.Status != WorkTaskStatus.Cancelled, cancellationToken);

        var logs = scope.ApplyLogScope(_db.WorkLogs.AsNoTracking());
        var pendingLogs = await logs.CountAsync(w => w.ApprovalStatus == WorkLogApprovalStatus.Pending, cancellationToken);
        var myPendingLogs = await _db.WorkLogs.AsNoTracking().CountAsync(
            w => w.UserId == CurrentUserId && w.ApprovalStatus == WorkLogApprovalStatus.Pending, cancellationToken);

        var plannedHours = await tasks
            .Where(t => t.Status != WorkTaskStatus.Cancelled)
            .SumAsync(t => (decimal?)t.EstimatedHours, cancellationToken) ?? 0m;
        var approvedHours = await logs
            .Where(w => w.ApprovalStatus == WorkLogApprovalStatus.Approved)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;
        var pendingApprovalHours = await logs
            .Where(w => w.ApprovalStatus == WorkLogApprovalStatus.Pending)
            .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        return new DashboardSummaryDto
        {
            NewRequests = newRequests,
            AwaitingReview = awaitingReview,
            AwaitingAssignment = awaitingAssignment,
            InProgressRequests = inProgress,
            OverdueRequests = overdueRequests,
            MyOpenRequests = myOpenRequests,
            ActiveTasks = activeTasks,
            CompletedTasks = completedTasks,
            MyActiveTasks = myActiveTasks,
            MyOverdueTasks = myOverdueTasks,
            PendingWorkLogs = pendingLogs,
            MyPendingWorkLogs = myPendingLogs,
            PlannedHours = plannedHours,
            ApprovedHours = approvedHours,
            PendingApprovalHours = pendingApprovalHours,
            RecentRequests = recentRequests
        };
    }

    public async Task<IReadOnlyList<WorkloadItemDto>> GetWorkloadAsync(CancellationToken cancellationToken)
    {
        if (!IsManager && !_currentUser.IsInRole(AppRoles.ITSupervisor))
        {
            throw new ForbiddenAccessException("مشاهده بار کاری تیم تنها برای مدیر یا سرپرست مجاز است.");
        }

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var scope = await ResolveScopeAsync(cancellationToken);

        var assignmentQuery = _db.TaskAssignments
            .AsNoTracking()
            .Where(a => a.IsActive && a.WorkTask.Status != WorkTaskStatus.Completed &&
                        a.WorkTask.Status != WorkTaskStatus.Verified &&
                        a.WorkTask.Status != WorkTaskStatus.Cancelled);

        var hoursQuery = _db.WorkLogs
            .AsNoTracking()
            .Where(w => w.ApprovalStatus == WorkLogApprovalStatus.Approved);

        var teamTaskQuery = _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.TeamId != null && t.Status != WorkTaskStatus.Cancelled);

        if (!scope.All)
        {
            var teamIds = scope.TeamIds;
            var userIds = scope.UserIds;
            assignmentQuery = assignmentQuery.Where(a =>
                userIds.Contains(a.UserId) ||
                (a.WorkTask.TeamId != null && teamIds.Contains(a.WorkTask.TeamId.Value)));
            hoursQuery = hoursQuery.Where(w => userIds.Contains(w.UserId));
            teamTaskQuery = teamTaskQuery.Where(t => t.TeamId != null && teamIds.Contains(t.TeamId.Value));
        }

        var byUser = await assignmentQuery
            .GroupBy(a => a.UserId)
            .Select(g => new
            {
                UserId = g.Key,
                ActiveTasks = g.Count(),
                Overdue = g.Count(a => a.WorkTask.DueDate < today)
            })
            .ToListAsync(cancellationToken);

        var hoursByUser = await hoursQuery
            .GroupBy(w => w.UserId)
            .Select(g => new { UserId = g.Key, Hours = g.Sum(w => w.HoursSpent) })
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            byUser.Select(b => b.UserId).Concat(hoursByUser.Select(h => h.UserId)).Distinct().ToList(),
            cancellationToken);

        var byTeam = await teamTaskQuery
            .GroupBy(t => t.TeamId!.Value)
            .Select(g => new
            {
                TeamId = g.Key,
                ActiveTasks = g.Count(t => t.Status != WorkTaskStatus.Completed && t.Status != WorkTaskStatus.Verified),
                Overdue = g.Count(t => t.DueDate < today && t.Status != WorkTaskStatus.Completed &&
                                       t.Status != WorkTaskStatus.Verified)
            })
            .ToListAsync(cancellationToken);

        var teams = await _db.Teams.AsNoTracking()
            .Where(t => byTeam.Select(b => b.TeamId).Contains(t.Id))
            .Select(t => new { t.Id, t.Name })
            .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

        var result = byUser.Select(b => new WorkloadItemDto
        {
            UserId = b.UserId,
            Name = users.TryGetValue(b.UserId, out var user) ? user.FullName : string.Empty,
            ActiveTasks = b.ActiveTasks,
            OverdueTasks = b.Overdue,
            ApprovedHours = hoursByUser.FirstOrDefault(h => h.UserId == b.UserId)?.Hours ?? 0m
        }).ToList();

        result.AddRange(byTeam.Select(b => new WorkloadItemDto
        {
            TeamId = b.TeamId,
            Name = teams.TryGetValue(b.TeamId, out var name) ? name : string.Empty,
            ActiveTasks = b.ActiveTasks,
            OverdueTasks = b.Overdue,
            ApprovedHours = 0m
        }));

        return result
            .OrderByDescending(w => w.ActiveTasks)
            .ThenByDescending(w => w.ApprovedHours)
            .ToList();
    }

    public async Task<RequestStatisticsDto> GetRequestStatisticsAsync(
        DateTime? fromDate,
        DateTime? toDate,
        ServiceRequestStatus? status,
        Guid? userId,
        CancellationToken cancellationToken)
    {
        ValidateDateRange(fromDate, toDate);

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var hasRequestFilters = fromDate.HasValue || toDate.HasValue || status.HasValue || userId.HasValue;
        var scope = await ResolveScopeAsync(cancellationToken);
        EnsureUserFilterAllowed(userId, scope);

        var requests = scope.ApplyRequestScope(_db.ServiceRequests.AsNoTracking(), CurrentUserId);

        if (userId.HasValue)
        {
            requests = requests.Where(r => r.RequesterId == userId.Value);
        }

        if (status.HasValue)
        {
            requests = requests.Where(r => r.Status == status.Value);
        }

        if (fromDate.HasValue)
        {
            requests = requests.Where(r => r.RequestedAt >= fromDate.Value.Date);
        }

        if (toDate.HasValue)
        {
            requests = requests.Where(r => r.RequestedAt < toDate.Value.Date.AddDays(1));
        }

        var total = await requests.CountAsync(cancellationToken);
        var open = await requests.CountAsync(
            r => r.Status != ServiceRequestStatus.Closed && r.Status != ServiceRequestStatus.Rejected, cancellationToken);
        var closed = await requests.CountAsync(r => r.Status == ServiceRequestStatus.Closed, cancellationToken);
        var overdue = await requests.CountAsync(
            r => r.RequiredDate != null && r.RequiredDate < today &&
                 r.Status != ServiceRequestStatus.Closed && r.Status != ServiceRequestStatus.Rejected,
            cancellationToken);

        var durations = await requests
            .Where(r => r.ResolvedAt != null)
            .Select(r => new { r.RequestedAt, r.ResolvedAt })
            .ToListAsync(cancellationToken);

        var averageResolutionHours = durations.Count == 0
            ? (double?)null
            : Math.Round(durations.Average(d => (d.ResolvedAt!.Value - d.RequestedAt).TotalHours), 1);

        var byUnit = await requests
            .GroupBy(r => r.OrganizationalUnitId)
            .Select(g => new { UnitId = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var unitNames = await _db.OrganizationalUnits.AsNoTracking()
            .Where(u => byUnit.Select(b => b.UnitId).Contains(u.Id))
            .Select(u => new { u.Id, u.Name })
            .ToDictionaryAsync(u => u.Id, u => u.Name, cancellationToken);

        var byCategory = await requests
            .GroupBy(r => r.ServiceCategoryId)
            .Select(g => new { CategoryId = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var categoryNames = await _db.ServiceCategories.AsNoTracking()
            .Where(c => byCategory.Select(b => b.CategoryId).Contains(c.Id))
            .Select(c => new { c.Id, c.Name })
            .ToDictionaryAsync(c => c.Id, c => c.Name, cancellationToken);

        var byStatus = await requests
            .GroupBy(r => r.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        // The requester breakdown is only meaningful for staff-scoped callers; requesters already see a single row.
        var byRequester = new List<CountByKeyDto>();
        if (!scope.OnlyOwnRequests)
        {
            var groupedByRequester = await requests
                .GroupBy(r => r.RequesterId)
                .Select(g => new { RequesterId = g.Key, Count = g.Count() })
                .OrderByDescending(g => g.Count)
                .Take(20)
                .ToListAsync(cancellationToken);

            var requesterNames = await _users.GetByIdsAsync(
                groupedByRequester.Select(g => g.RequesterId).ToList(), cancellationToken);

            byRequester = groupedByRequester
                .Select(g => new CountByKeyDto
                {
                    Key = requesterNames.TryGetValue(g.RequesterId, out var requester) && !string.IsNullOrWhiteSpace(requester.FullName)
                        ? requester.FullName
                        : "نامشخص",
                    Count = g.Count
                })
                .ToList();
        }

        // Deadline list: with filters, show every filtered request that has a required date. Without
        // filters, show the 10 newest requests even when no deadline was entered, so the report is
        // never unexpectedly empty. Overdue rows are ordered first only in the filtered view.
        var selectedRequests = hasRequestFilters
            ? requests.Where(r => r.RequiredDate != null).OrderByDescending(r => r.RequestedAt)
            : requests.OrderByDescending(r => r.RequestedAt).Take(10);

        var dueRows = await selectedRequests
            .Select(r => new
            {
                r.Id,
                r.RequestNumber,
                r.Subject,
                r.Status,
                r.RequiredDate,
                r.RequestedAt,
                r.RequesterId,
                AssignedUserId = r.Assignments.Where(a => a.IsCurrent).Select(a => a.AssignedToUserId).FirstOrDefault(),
                AssignedTeamId = r.Assignments.Where(a => a.IsCurrent).Select(a => a.AssignedToTeamId).FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        var deadlineUserIds = dueRows
            .SelectMany(r => new[] { r.RequesterId, r.AssignedUserId ?? Guid.Empty })
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        var deadlineUsers = await _users.GetByIdsAsync(deadlineUserIds, cancellationToken);

        var assignedTeamIds = dueRows.Where(r => r.AssignedTeamId.HasValue)
            .Select(r => r.AssignedTeamId!.Value).Distinct().ToList();
        var teamNames = await _db.Teams.AsNoTracking()
            .Where(t => assignedTeamIds.Contains(t.Id))
            .Select(t => new { t.Id, t.Name })
            .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

        var dueRequests = dueRows
            .Select(r =>
            {
                var isOverdue = r.RequiredDate < today && r.Status != ServiceRequestStatus.Closed &&
                                r.Status != ServiceRequestStatus.Rejected;
                string? assignedTo = null;
                if (r.AssignedUserId.HasValue &&
                    deadlineUsers.TryGetValue(r.AssignedUserId.Value, out var assignedUser))
                {
                    assignedTo = assignedUser.FullName;
                }
                if (string.IsNullOrWhiteSpace(assignedTo) && r.AssignedTeamId.HasValue &&
                    teamNames.TryGetValue(r.AssignedTeamId.Value, out var teamName))
                {
                    assignedTo = teamName;
                }
                return new RequestDeadlineItemDto
                {
                    Id = r.Id,
                    RequestNumber = r.RequestNumber,
                    Subject = r.Subject,
                    Status = r.Status.ToString(),
                    DueDate = r.RequiredDate,
                    IsOverdue = isOverdue,
                    RequesterName = deadlineUsers.TryGetValue(r.RequesterId, out var requester)
                        ? requester.FullName
                        : null,
                    AssignedTo = assignedTo
                };
            })
            .ToList();

        if (hasRequestFilters)
        {
            dueRequests = dueRequests
                .OrderByDescending(r => r.IsOverdue)
                .ThenBy(r => r.DueDate)
                .ToList();
        }

        return new RequestStatisticsDto
        {
            TotalCount = total,
            OpenCount = open,
            ClosedCount = closed,
            OverdueCount = overdue,
            AverageResolutionHours = averageResolutionHours,
            DueRequests = dueRequests,
            ByUnit = byUnit
                .Select(b => new CountByKeyDto
                {
                    Key = unitNames.TryGetValue(b.UnitId, out var name) ? name : "نامشخص",
                    Count = b.Count
                })
                .OrderByDescending(b => b.Count)
                .ToList(),
            ByCategory = byCategory
                .Select(b => new CountByKeyDto
                {
                    Key = categoryNames.TryGetValue(b.CategoryId, out var name) ? name : "نامشخص",
                    Count = b.Count
                })
                .OrderByDescending(b => b.Count)
                .ToList(),
            ByStatus = byStatus
                .Select(b => new CountByKeyDto { Key = b.Status.ToString(), Count = b.Count })
                .OrderByDescending(b => b.Count)
                .ToList(),
            ByRequester = byRequester
        };
    }

    public async Task<IReadOnlyList<TaskEffortReportItemDto>> GetTaskEffortReportAsync(
        DateTime? fromDate,
        DateTime? toDate,
        WorkTaskStatus? status,
        Guid? userId,
        CancellationToken cancellationToken)
    {
        ValidateDateRange(fromDate, toDate);

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var scope = await ResolveScopeAsync(cancellationToken);
        EnsureUserFilterAllowed(userId, scope);

        var tasks = _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Status != WorkTaskStatus.Cancelled);

        tasks = scope.ApplyTaskScope(tasks, CurrentUserId);

        if (fromDate.HasValue)
        {
            tasks = tasks.Where(t => t.CreatedAt >= fromDate.Value.Date);
        }

        if (toDate.HasValue)
        {
            tasks = tasks.Where(t => t.CreatedAt < toDate.Value.Date.AddDays(1));
        }

        if (status.HasValue)
        {
            tasks = tasks.Where(t => t.Status == status.Value);
        }

        if (userId.HasValue)
        {
            tasks = tasks.Where(t => t.Assignments.Any(a => a.IsActive && a.UserId == userId.Value));
        }

        var scopedUserIds = scope.UserIds;
        var allUsers = scope.All;
        var rows = await tasks
            .Select(t => new
            {
                t.Id,
                t.TaskNumber,
                t.Title,
                t.Status,
                t.EstimatedHours,
                t.CompletionPercentage,
                t.DueDate,
                Approved = _db.WorkLogs
                    .Where(w => w.WorkTaskId == t.Id && w.ApprovalStatus == WorkLogApprovalStatus.Approved &&
                                (allUsers || scopedUserIds.Contains(w.UserId)))
                    .Sum(w => (decimal?)w.HoursSpent) ?? 0m
            })
            .OrderByDescending(t => t.EstimatedHours)
            .ToListAsync(cancellationToken);

        return rows.Select(r => new TaskEffortReportItemDto
        {
            WorkTaskId = r.Id,
            TaskNumber = r.TaskNumber,
            Title = r.Title,
            Status = r.Status.ToString(),
            EstimatedHours = r.EstimatedHours,
            ApprovedHours = r.Approved,
            DeviationPercent = r.EstimatedHours <= 0
                ? null
                : Math.Round((r.Approved - r.EstimatedHours) / r.EstimatedHours * 100m, 1),
            CompletionPercentage = r.CompletionPercentage,
            DueDate = r.DueDate,
            IsOverdue = r.DueDate < today && r.Status != WorkTaskStatus.Completed &&
                        r.Status != WorkTaskStatus.Verified
        }).ToList();
    }

    public async Task<IReadOnlyList<ReportUserOptionDto>> GetReportUserOptionsAsync(
        CancellationToken cancellationToken)
    {
        var scope = await ResolveScopeAsync(cancellationToken);

        // A requester may only filter by themselves; staff may pick any active account.
        if (!scope.All)
        {
            if (scope.OnlyOwnRequests)
            {
                var current = await _users.GetByIdAsync(CurrentUserId, cancellationToken);
                return new[]
                {
                    new ReportUserOptionDto { Id = current.Id, Name = current.FullName, UserName = current.UserName }
                };
            }

            var scopedUsers = await _users.GetByIdsAsync(scope.UserIds, cancellationToken);
            return scopedUsers.Values
                .Where(u => u.IsActive)
                .OrderBy(u => u.FullName)
                .Select(u => new ReportUserOptionDto { Id = u.Id, Name = u.FullName, UserName = u.UserName })
                .ToList();
        }

        var users = new List<UserSummaryDto>();
        var page = 1;
        while (true)
        {
            var result = await _users.GetUsersAsync(
                new UserQuery { IsActive = true, Page = page, PageSize = PageQuery.MaxPageSize },
                cancellationToken);

            users.AddRange(result.Items);
            if (page >= result.TotalPages)
            {
                break;
            }

            page++;
        }

        return users
            .OrderBy(u => u.FullName)
            .Select(u => new ReportUserOptionDto { Id = u.Id, Name = u.FullName, UserName = u.UserName })
            .ToList();
    }

    private static void ValidateDateRange(DateTime? fromDate, DateTime? toDate)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value.Date > toDate.Value.Date)
        {
            throw new DomainException("تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.");
        }
    }
}
