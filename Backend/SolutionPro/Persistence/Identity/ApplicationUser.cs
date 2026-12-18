using Microsoft.AspNetCore.Identity;

namespace SolutionPro.Persistence.Identity;

/// <summary>
/// Application user. Identity data lives in the persistence layer so the domain only ever sees user ids.
/// </summary>
public class ApplicationUser : IdentityUser<Guid>
{
    public string FullName { get; set; } = string.Empty;
    public string? PersonnelNumber { get; set; }
    public string? Rank { get; set; }
    public Guid? OrganizationalUnitId { get; set; }
    public Guid? PositionId { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
}
