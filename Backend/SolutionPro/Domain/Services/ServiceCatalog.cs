using SolutionPro.Domain.Common;

namespace SolutionPro.Domain.Services;

/// <summary>
/// Service categories and types are managed data, never hard-coded enums.
/// </summary>
public class ServiceCategory : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<ServiceType> Types { get; set; } = new List<ServiceType>();
}

public class ServiceType : AuditableEntity
{
    public Guid ServiceCategoryId { get; set; }
    public ServiceCategory ServiceCategory { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid? DefaultTeamId { get; set; }
    public bool IsActive { get; set; } = true;
}
