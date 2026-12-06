using SolutionPro.Domain.Common;

namespace SolutionPro.Domain.Organization;

public class Skill : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UserSkill : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid SkillId { get; set; }
    public Skill Skill { get; set; } = null!;

    /// <summary>Self-assessed proficiency from 1 to 5.</summary>
    public int Level { get; set; }
}

public class TeamSkill : BaseEntity
{
    public Guid TeamId { get; set; }
    public Team Team { get; set; } = null!;
    public Guid SkillId { get; set; }
    public Skill Skill { get; set; } = null!;
}
