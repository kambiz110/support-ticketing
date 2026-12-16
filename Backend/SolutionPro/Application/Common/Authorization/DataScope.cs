using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Requests;
using SolutionPro.Domain.Tasks;
using SolutionPro.Domain.WorkLogs;

namespace SolutionPro.Application.Common.Authorization;

/// <summary>
/// Row-level visibility resolved once per request from the caller's role and active team membership.
/// Managers see everything, supervisors see themselves plus their active teams, experts see only
/// work assigned directly to them (or submitted by them), and other accounts see only their own data.
/// </summary>
public sealed record DataScope(
    bool All,
    bool OnlyOwnRequests,
    List<Guid> TeamIds,
    List<Guid> UserIds)
{
    public static async Task<DataScope> ResolveAsync(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        CancellationToken cancellationToken)
    {
        var currentUserId = currentUser.UserId
            ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

        if (currentUser.IsInRole(AppRoles.SystemAdministrator) ||
            currentUser.IsInRole(AppRoles.ITManager))
        {
            return new DataScope(true, false, new List<Guid>(), new List<Guid>());
        }

        if (currentUser.IsInRole(AppRoles.ITSupervisor))
        {
            var teamIds = await db.TeamMembers.AsNoTracking()
                .Where(m => m.UserId == currentUserId && m.IsActive)
                .Select(m => m.TeamId)
                .Distinct()
                .ToListAsync(cancellationToken);

            var userIds = new List<Guid> { currentUserId };
            if (teamIds.Count > 0)
            {
                var memberIds = await db.TeamMembers.AsNoTracking()
                    .Where(m => teamIds.Contains(m.TeamId) && m.IsActive)
                    .Select(m => m.UserId)
                    .Distinct()
                    .ToListAsync(cancellationToken);
                userIds.AddRange(memberIds.Where(id => id != currentUserId));
            }

            return new DataScope(false, false, teamIds, userIds);
        }

        if (currentUser.IsInRole(AppRoles.ITExpert))
        {
            // Team membership alone never widens an expert's scope: only direct assignments
            // (or requests submitted by the expert) are visible.
            return new DataScope(false, false, new List<Guid>(), new List<Guid> { currentUserId });
        }

        return new DataScope(false, true, new List<Guid>(), new List<Guid> { currentUserId });
    }

    public IQueryable<ServiceRequest> ApplyRequestScope(
        IQueryable<ServiceRequest> requests,
        Guid currentUserId)
    {
        if (All)
        {
            return requests;
        }

        if (OnlyOwnRequests)
        {
            return requests.Where(r => r.RequesterId == currentUserId);
        }

        var teamIds = TeamIds;
        var userIds = UserIds;
        return requests.Where(r =>
            r.RequesterId == currentUserId ||
            r.Assignments.Any(a =>
                a.IsCurrent &&
                ((a.AssignedToTeamId != null && teamIds.Contains(a.AssignedToTeamId.Value)) ||
                 (a.AssignedToUserId != null && userIds.Contains(a.AssignedToUserId.Value)))));
    }

    public IQueryable<WorkTask> ApplyTaskScope(
        IQueryable<WorkTask> tasks,
        Guid currentUserId)
    {
        if (All)
        {
            return tasks;
        }

        if (OnlyOwnRequests)
        {
            return tasks.Where(t => t.Assignments.Any(a => a.IsActive && a.UserId == currentUserId));
        }

        var teamIds = TeamIds;
        var userIds = UserIds;
        return tasks.Where(t =>
            t.CreatedByUserId == currentUserId ||
            (t.TeamId != null && teamIds.Contains(t.TeamId.Value)) ||
            t.Assignments.Any(a => a.IsActive && userIds.Contains(a.UserId)));
    }

    public IQueryable<WorkLog> ApplyLogScope(IQueryable<WorkLog> logs)
    {
        if (All)
        {
            return logs;
        }

        var userIds = UserIds;
        return logs.Where(w => userIds.Contains(w.UserId));
    }

    public bool AllowsRequest(ServiceRequest request, Guid currentUserId)
    {
        if (All || request.RequesterId == currentUserId)
        {
            return true;
        }

        if (OnlyOwnRequests)
        {
            return false;
        }

        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        if (current is null)
        {
            return false;
        }

        return (current.AssignedToTeamId is { } teamId && TeamIds.Contains(teamId)) ||
               (current.AssignedToUserId is { } assignedUserId && UserIds.Contains(assignedUserId));
    }

    public bool AllowsTask(WorkTask task, Guid currentUserId)
    {
        if (All || task.CreatedByUserId == currentUserId)
        {
            return true;
        }

        if (OnlyOwnRequests)
        {
            return task.Assignments.Any(a => a.IsActive && a.UserId == currentUserId);
        }

        return (task.TeamId is { } teamId && TeamIds.Contains(teamId)) ||
               task.Assignments.Any(a => a.IsActive && UserIds.Contains(a.UserId));
    }
}
