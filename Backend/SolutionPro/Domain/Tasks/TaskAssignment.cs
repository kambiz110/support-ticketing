using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.Tasks;

public class TaskAssignment : BaseEntity
{
    public Guid WorkTaskId { get; set; }
    public WorkTask WorkTask { get; set; } = null!;
    public Guid UserId { get; set; }
    public Guid AssignedByUserId { get; set; }
    public DateTime AssignedAt { get; set; }
    public ResponsibilityType ResponsibilityType { get; set; } = ResponsibilityType.Owner;
    public bool IsActive { get; set; } = true;
}
