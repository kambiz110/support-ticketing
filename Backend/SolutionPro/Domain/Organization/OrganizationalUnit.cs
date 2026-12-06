using SolutionPro.Domain.Common;

namespace SolutionPro.Domain.Organization;

public class OrganizationalUnit : AuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public Guid? ParentId { get; set; }
    public OrganizationalUnit? Parent { get; set; }
    public ICollection<OrganizationalUnit> Children { get; set; } = new List<OrganizationalUnit>();
    public bool IsActive { get; set; } = true;
}

public class Position : AuditableEntity
{
    public string Title { get; set; } = string.Empty;
    public Guid? OrganizationalUnitId { get; set; }
    public OrganizationalUnit? OrganizationalUnit { get; set; }
    public bool IsActive { get; set; } = true;
}
