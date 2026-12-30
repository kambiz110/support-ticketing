using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.Tasks;

/// <summary>
/// Audit trail of a task's workflow: status changes, returns to a higher level, resumes and
/// assignment changes. It keeps the reason and the actor of a return visible to the supervisor
/// and to the assignees after the task leaves the OnHold state.
/// </summary>
public class TaskHistory : BaseEntity
{
    public Guid WorkTaskId { get; set; }
    public WorkTask WorkTask { get; set; } = null!;
    public TaskHistoryAction Action { get; set; }
    public WorkTaskStatus? FromStatus { get; set; }
    public WorkTaskStatus? ToStatus { get; set; }
    public Guid PerformedByUserId { get; set; }
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
}
