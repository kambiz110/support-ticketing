using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Enums;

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

    private bool IsStaff =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager) ||
        _currentUser.IsInRole(AppRoles.ITSupervisor) || _currentUser.IsInRole(AppRoles.ITExpert) ||
        _currentUser.IsInRole(AppRoles.Auditor);

    private bool IsManager =>
        _currentUser.IsInRole(AppRoles.SystemAdministrator) || _currentUser.IsInRole(AppRoles.ITManager);

    public async Task<DashboardSummaryDto> GetSummaryAsync(CancellationToken cancellationToken)
    {
        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;

        // Requesters get only their own numbers; staff get department-wide counters.
        var requests = _db.ServiceRequests.AsNoTracking();
        if (!IsStaff)
        {
            requests = requests.Where(r => r.RequesterId == CurrentUserId);
        }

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

        var tasks = _db.WorkTasks.AsNoTracking();
        var activeTasks = await tasks.CountAsync(
            t => t.Status != WorkTaskStatus.Completed && t.Status != WorkTaskStatus.Verified &&
                 t.Status != WorkTaskStatus.Cancelled, cancellationToken);
        var completedTasks = await tasks.CountAsync(
            t => t.Status == WorkTaskStatus.Completed || t.Status == WorkTaskStatus.Verified, cancellationToken);

        var myTasks = tasks.Where(t => t.Assignments.Any(a =>
            a.IsActive && (a.UserId == CurrentUserId ||
                           (t.TeamId != null && _db.TeamMembers.Any(m =>
                               m.TeamId == t.TeamId && m.UserId == CurrentUserId && m.IsActive)))));

        var myActiveTasks = await myTasks.CountAsync(
            t => t.Status != WorkTaskStatus.Completed && t.Status != WorkTaskStatus.Verified &&
                 t.Status != WorkTaskStatus.Cancelled, cancellationToken);
        var myOverdueTasks = await myTasks.CountAsync(
            t => t.DueDate < today && t.Status != WorkTaskStatus.Completed &&
                 t.Status != WorkTaskStatus.Verified && t.Status != WorkTaskStatus.Cancelled, cancellationToken);

        var logs = _db.WorkLogs.AsNoTracking();
        var pendingLogs = await logs.CountAsync(w => w.ApprovalStatus == WorkLogApprovalStatus.Pending, cancellationToken);
        var myPendingLogs = await logs.CountAsync(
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
            PendingApprovalHours = pendingApprovalHours
        };
    }

    public async Task<IReadOnlyList<WorkloadItemDto>> GetWorkloadAsync(CancellationToken cancellationToken)
    {
        if (!IsManager && !_currentUser.IsInRole(AppRoles.ITSupervisor))
        {
            throw new ForbiddenAccessException("مشاهده بار کاری تیم تنها برای مدیر یا سرپرست مجاز است.");
        }

        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;

        var byUser = await _db.TaskAssignments
            .AsNoTracking()
            .Where(a => a.IsActive && a.WorkTask.Status != WorkTaskStatus.Completed &&
                        a.WorkTask.Status != WorkTaskStatus.Verified &&
                        a.WorkTask.Status != WorkTaskStatus.Cancelled)
            .GroupBy(a => a.UserId)
            .Select(g => new
            {
                UserId = g.Key,
                ActiveTasks = g.Count(),
                Overdue = g.Count(a => a.WorkTask.DueDate < today)
            })
            .ToListAsync(cancellationToken);

        var hoursByUser = await _db.WorkLogs
            .AsNoTracking()
            .Where(w => w.ApprovalStatus == WorkLogApprovalStatus.Approved)
            .GroupBy(w => w.UserId)
            .Select(g => new { UserId = g.Key, Hours = g.Sum(w => w.HoursSpent) })
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            byUser.Select(b => b.UserId).Concat(hoursByUser.Select(h => h.UserId)).Distinct().ToList(),
            cancellationToken);

        var byTeam = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.TeamId != null && t.Status != WorkTaskStatus.Cancelled)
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
        CancellationToken cancellationToken)
    {
        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;

        var requests = _db.ServiceRequests.AsNoTracking();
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

        return new RequestStatisticsDto
        {
            TotalCount = total,
            OpenCount = open,
            ClosedCount = closed,
            OverdueCount = overdue,
            AverageResolutionHours = averageResolutionHours,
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
                .ToList()
        };
    }

    public async Task<IReadOnlyList<TaskEffortReportItemDto>> GetTaskEffortReportAsync(CancellationToken cancellationToken)
    {
        var rows = await _db.WorkTasks
            .AsNoTracking()
            .Where(t => t.Status != WorkTaskStatus.Cancelled)
            .Select(t => new
            {
                t.Id,
                t.TaskNumber,
                t.Title,
                t.Status,
                t.EstimatedHours,
                t.CompletionPercentage,
                Approved = _db.WorkLogs
                    .Where(w => w.WorkTaskId == t.Id && w.ApprovalStatus == WorkLogApprovalStatus.Approved)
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
            CompletionPercentage = r.CompletionPercentage
        }).ToList();
    }
}
