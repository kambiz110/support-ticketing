using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Application.Features.CurrentActions;

public class CurrentActionService : ICurrentActionService
{
    private const int MaxTake = 500;

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public CurrentActionService(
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

    public async Task<CurrentActionsDto> GetCurrentActionsAsync(int? take, CancellationToken cancellationToken)
    {
        var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        var currentUserId = CurrentUserId;

        // DataScope resolves in the same precedence order; an expert's scope is narrowed further to
        // direct assignments so team membership never leaks work into someone else's queue.
        var isManagerScope = _currentUser.IsInRole(AppRoles.SystemAdministrator) ||
                             _currentUser.IsInRole(AppRoles.ITManager);
        var isSupervisorScope = !isManagerScope && _currentUser.IsInRole(AppRoles.ITSupervisor);
        var isExpertScope = !isManagerScope && !isSupervisorScope &&
                            _currentUser.IsInRole(AppRoles.ITExpert);

        var requestQuery = scope.ApplyRequestScope(_db.ServiceRequests.AsNoTracking(), currentUserId)
            .Where(r => r.Status != ServiceRequestStatus.Closed &&
                        r.Status != ServiceRequestStatus.Rejected &&
                        r.Status != ServiceRequestStatus.Resolved);

        if (isExpertScope)
        {
            requestQuery = requestQuery.Where(r => r.Assignments.Any(a =>
                a.IsCurrent && a.AssignedToUserId == currentUserId));
        }

        var requestRows = await requestQuery
            .Select(r => new RequestRow
            {
                Id = r.Id,
                Number = r.RequestNumber,
                Title = r.Subject,
                Status = (int)r.Status,
                Priority = r.Priority,
                RequesterId = r.RequesterId,
                RequiredDate = r.RequiredDate,
                RequestedAt = r.RequestedAt,
                AssignmentDueAt = r.Assignments
                    .Where(a => a.IsCurrent)
                    .Select(a => a.DueAt)
                    .FirstOrDefault(),
                AssignedToUserId = r.Assignments
                    .Where(a => a.IsCurrent)
                    .Select(a => a.AssignedToUserId)
                    .FirstOrDefault(),
                AssignedToTeamId = r.Assignments
                    .Where(a => a.IsCurrent)
                    .Select(a => a.AssignedToTeamId)
                    .FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        var taskQuery = scope.ApplyTaskScope(_db.WorkTasks.AsNoTracking(), currentUserId)
            .Where(t => t.Status != WorkTaskStatus.Completed &&
                        t.Status != WorkTaskStatus.Verified &&
                        t.Status != WorkTaskStatus.Cancelled);

        if (isExpertScope)
        {
            taskQuery = taskQuery.Where(t => t.Assignments.Any(a => a.IsActive && a.UserId == currentUserId));
        }

        // A task returned to a higher level is no longer actionable for the assignee; it becomes a
        // review item for supervisors, managers and the system administrator.
        if (!isManagerScope && !isSupervisorScope)
        {
            taskQuery = taskQuery.Where(t => t.Status != WorkTaskStatus.OnHold);
        }

        var taskRows = await taskQuery
            .Select(t => new TaskRow
            {
                Id = t.Id,
                Number = t.TaskNumber,
                Title = t.Title,
                Status = (int)t.Status,
                Priority = t.Priority,
                DueDate = t.DueDate,
                RelatedRequestId = t.RelatedRequestId,
                CompletionPercentage = t.CompletionPercentage,
                CreatedAt = t.CreatedAt,
                TeamId = t.TeamId
            })
            .ToListAsync(cancellationToken);

        var taskIds = taskRows.Select(t => t.Id).ToList();
        var taskAssignees = taskIds.Count == 0
            ? new List<TaskAssigneeRow>()
            : await _db.TaskAssignments.AsNoTracking()
                .Where(a => taskIds.Contains(a.WorkTaskId) && a.IsActive)
                .Select(a => new TaskAssigneeRow { WorkTaskId = a.WorkTaskId, UserId = a.UserId })
                .ToListAsync(cancellationToken);

        var assigneesByTask = taskAssignees
            .GroupBy(a => a.WorkTaskId)
            .ToDictionary(g => g.Key, g => g.Select(a => a.UserId).Distinct().ToList());

        var userIds = requestRows
            .SelectMany(r => new[] { r.RequesterId, r.AssignedToUserId ?? Guid.Empty })
            .Concat(taskAssignees.Select(a => a.UserId))
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        var users = await _users.GetByIdsAsync(userIds, cancellationToken);

        var teamIds = requestRows
            .Where(r => r.AssignedToTeamId.HasValue)
            .Select(r => r.AssignedToTeamId!.Value)
            .Concat(taskRows.Where(t => t.TeamId.HasValue).Select(t => t.TeamId!.Value))
            .Distinct()
            .ToList();
        var teamNames = teamIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _db.Teams.AsNoTracking()
                .Where(t => teamIds.Contains(t.Id))
                .Select(t => new { t.Id, t.Name })
                .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

        var items = new List<CurrentActionItemDto>(requestRows.Count + taskRows.Count);

        foreach (var row in requestRows)
        {
            var dueDate = row.RequiredDate ?? row.AssignmentDueAt;
            var assignedTo = ResolveAssignee(
                row.AssignedToUserId,
                row.AssignedToTeamId,
                users,
                teamNames);

            items.Add(new CurrentActionItemDto
            {
                Kind = CurrentActionKinds.Request,
                Id = row.Id,
                Number = row.Number,
                Title = row.Title,
                Status = row.Status,
                Priority = row.Priority,
                DueDate = dueDate,
                IsOverdue = dueDate.HasValue && dueDate.Value.Date < today,
                RequesterName = users.TryGetValue(row.RequesterId, out var requester) &&
                                !string.IsNullOrWhiteSpace(requester.FullName)
                    ? requester.FullName
                    : null,
                AssignedTo = assignedTo,
                CreatedAt = row.RequestedAt
            });
        }

        foreach (var row in taskRows)
        {
            var assigneeNames = assigneesByTask.TryGetValue(row.Id, out var ids)
                ? ids
                    .Select(id => users.TryGetValue(id, out var user) ? user.FullName : null)
                    .Where(name => !string.IsNullOrWhiteSpace(name))
                    .Select(name => name!)
                    .Distinct()
                    .ToList()
                : new List<string>();

            var assignedTo = assigneeNames.Count > 0
                ? string.Join("، ", assigneeNames)
                : row.TeamId.HasValue && teamNames.TryGetValue(row.TeamId.Value, out var teamName)
                    ? teamName
                    : null;

            items.Add(new CurrentActionItemDto
            {
                Kind = CurrentActionKinds.Task,
                Id = row.Id,
                Number = row.Number,
                Title = row.Title,
                Status = row.Status,
                Priority = row.Priority,
                DueDate = row.DueDate,
                IsOverdue = row.DueDate.Date < today,
                AssignedTo = assignedTo,
                RelatedRequestId = row.RelatedRequestId,
                CreatedAt = row.CreatedAt,
                CompletionPercentage = row.CompletionPercentage
            });
        }

        var ordered = items
            .OrderByDescending(i => i.IsOverdue)
            .ThenBy(i => i.DueDate.HasValue ? 0 : 1)
            .ThenBy(i => i.DueDate ?? DateTime.MaxValue)
            .ThenByDescending(i => (int)i.Priority)
            .ThenBy(i => i.CreatedAt)
            .ToList();

        var limit = take.HasValue ? Math.Clamp(take.Value, 0, MaxTake) : (int?)null;
        var visible = limit.HasValue ? ordered.Take(limit.Value).ToList() : ordered;

        return new CurrentActionsDto
        {
            TotalCount = ordered.Count,
            RequestCount = requestRows.Count,
            TaskCount = taskRows.Count,
            OverdueCount = ordered.Count(i => i.IsOverdue),
            Items = visible
        };
    }

    private static string? ResolveAssignee(
        Guid? assignedToUserId,
        Guid? assignedToTeamId,
        IReadOnlyDictionary<Guid, UserSummaryDto> users,
        IReadOnlyDictionary<Guid, string> teamNames)
    {
        if (assignedToUserId.HasValue &&
            users.TryGetValue(assignedToUserId.Value, out var user) &&
            !string.IsNullOrWhiteSpace(user.FullName))
        {
            return user.FullName;
        }

        if (assignedToTeamId.HasValue && teamNames.TryGetValue(assignedToTeamId.Value, out var teamName))
        {
            return teamName;
        }

        return null;
    }

    private sealed record RequestRow
    {
        public Guid Id { get; init; }
        public string Number { get; init; } = string.Empty;
        public string Title { get; init; } = string.Empty;
        public int Status { get; init; }
        public Priority Priority { get; init; }
        public Guid RequesterId { get; init; }
        public DateTime? RequiredDate { get; init; }
        public DateTime RequestedAt { get; init; }
        public DateTime? AssignmentDueAt { get; init; }
        public Guid? AssignedToUserId { get; init; }
        public Guid? AssignedToTeamId { get; init; }
    }

    private sealed record TaskRow
    {
        public Guid Id { get; init; }
        public string Number { get; init; } = string.Empty;
        public string Title { get; init; } = string.Empty;
        public int Status { get; init; }
        public Priority Priority { get; init; }
        public DateTime DueDate { get; init; }
        public Guid? RelatedRequestId { get; init; }
        public int CompletionPercentage { get; init; }
        public DateTime CreatedAt { get; init; }
        public Guid? TeamId { get; init; }
    }

    private sealed record TaskAssigneeRow
    {
        public Guid WorkTaskId { get; init; }
        public Guid UserId { get; init; }
    }
}
