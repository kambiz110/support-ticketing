using Microsoft.EntityFrameworkCore;
using SolutionPro.Domain.Files;
using SolutionPro.Domain.Organization;
using SolutionPro.Domain.Requests;
using SolutionPro.Domain.Services;
using SolutionPro.Domain.Tasks;
using SolutionPro.Domain.WorkLogs;

namespace SolutionPro.Application.Common.Interfaces;

/// <summary>
/// Persistence contract used by the application layer. It exposes only the aggregates the use cases
/// need; the EF Core implementation lives in the Persistence project.
/// </summary>
public interface IApplicationDbContext
{
    DbSet<OrganizationalUnit> OrganizationalUnits { get; }
    DbSet<Position> Positions { get; }
    DbSet<Team> Teams { get; }
    DbSet<TeamMember> TeamMembers { get; }
    DbSet<Skill> Skills { get; }
    DbSet<UserSkill> UserSkills { get; }
    DbSet<TeamSkill> TeamSkills { get; }
    DbSet<ServiceCategory> ServiceCategories { get; }
    DbSet<ServiceType> ServiceTypes { get; }
    DbSet<ServiceRequest> ServiceRequests { get; }
    DbSet<RequestAssignment> RequestAssignments { get; }
    DbSet<RequestComment> RequestComments { get; }
    DbSet<RequestHistory> RequestHistories { get; }
    DbSet<WorkTask> WorkTasks { get; }
    DbSet<TaskAssignment> TaskAssignments { get; }
    DbSet<TaskHistory> TaskHistories { get; }
    DbSet<WorkLog> WorkLogs { get; }
    DbSet<Attachment> Attachments { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
