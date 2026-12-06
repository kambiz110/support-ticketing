using SolutionPro.Domain.Common;

namespace SolutionPro.Domain.Organization;

/// <summary>
/// Specialist group (team) that requests and tasks can be assigned to.
/// </summary>
public class Team : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid? ServiceCategoryId { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<TeamMember> Members { get; set; } = new List<TeamMember>();
    public ICollection<TeamSkill> Skills { get; set; } = new List<TeamSkill>();
}

public class TeamMember : BaseEntity
{
    public Guid TeamId { get; set; }
    public Team Team { get; set; } = null!;
    public Guid UserId { get; set; }
    public bool IsLeader { get; set; }
    public DateTime JoinedAt { get; set; }
    public bool IsActive { get; set; } = true;
}
