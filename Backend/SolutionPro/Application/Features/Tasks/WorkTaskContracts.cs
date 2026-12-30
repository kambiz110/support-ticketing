using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Tasks;

namespace SolutionPro.Application.Features.Tasks;

public sealed record TaskAssignmentDto
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public string UserFullName { get; init; } = string.Empty;
    public ResponsibilityType ResponsibilityType { get; init; }
    public bool IsActive { get; init; }
    public DateTime AssignedAt { get; init; }
}

/// <summary>One active assignee's share of the work on a shared task, so every role sees who did what.</summary>
public sealed record TaskAssigneeProgressDto
{
    public Guid UserId { get; init; }
    public string UserFullName { get; init; } = string.Empty;
    public ResponsibilityType ResponsibilityType { get; init; }
    public decimal ApprovedHours { get; init; }
    public decimal PendingHours { get; init; }
    public int LogCount { get; init; }
    public int? LatestCompletionPercentage { get; init; }
    public DateTime? LastWorkDate { get; init; }
}

public record WorkTaskListItemDto
{
    public Guid Id { get; init; }
    public string TaskNumber { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public WorkTaskStatus Status { get; init; }
    public Priority Priority { get; init; }
    public DateTime StartDate { get; init; }
    public DateTime DueDate { get; init; }
    public decimal EstimatedHours { get; init; }
    public decimal EffortConsumedHours { get; init; }
    public decimal? EffortProgressPercent { get; init; }
    public int CompletionPercentage { get; init; }
    public Guid? TeamId { get; init; }
    public string TeamName { get; init; } = string.Empty;
    public Guid? RelatedRequestId { get; init; }
    public string? RelatedRequestNumber { get; init; }
    public IReadOnlyList<string> AssigneeNames { get; init; } = Array.Empty<string>();
    public bool IsOverdue { get; init; }
}

public sealed record WorkTaskDetailDto : WorkTaskListItemDto
{
    public string? Description { get; init; }
    public Guid CreatedByUserId { get; init; }
    public string CreatedByName { get; init; } = string.Empty;
    public Guid? ParentTaskId { get; init; }
    public IReadOnlyList<TaskAssignmentDto> Assignments { get; init; } = Array.Empty<TaskAssignmentDto>();
    public IReadOnlyList<TaskAssigneeProgressDto> AssigneeProgress { get; init; } = Array.Empty<TaskAssigneeProgressDto>();
    public IReadOnlyList<Guid> SubTaskIds { get; init; } = Array.Empty<Guid>();
    public decimal PendingHours { get; init; }

    /// <summary>Latest return while the task is OnHold; null when the task is not waiting for review.</summary>
    public TaskHistoryDto? ReturnInfo { get; init; }
    public IReadOnlyList<TaskHistoryDto> History { get; init; } = Array.Empty<TaskHistoryDto>();
}

public sealed record TaskHistoryDto
{
    public Guid Id { get; init; }
    public TaskHistoryAction Action { get; init; }
    public WorkTaskStatus? FromStatus { get; init; }
    public WorkTaskStatus? ToStatus { get; init; }
    public Guid PerformedByUserId { get; init; }
    public string PerformedByName { get; init; } = string.Empty;
    public string? Note { get; init; }
    public DateTime CreatedAt { get; init; }
}

public sealed record CreateWorkTaskRequest
{
    public string Title { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? TeamId { get; init; }
    public Guid? RelatedRequestId { get; init; }
    public Guid? ParentTaskId { get; init; }
    public DateTime StartDate { get; init; }
    public DateTime DueDate { get; init; }
    public decimal EstimatedHours { get; init; }
    public Priority Priority { get; init; } = Priority.Normal;
    public IReadOnlyList<Guid> AssigneeIds { get; init; } = Array.Empty<Guid>();
}

public sealed record UpdateWorkTaskRequest
{
    public string Title { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? TeamId { get; init; }
    public DateTime StartDate { get; init; }
    public DateTime DueDate { get; init; }
    public decimal EstimatedHours { get; init; }
    public Priority Priority { get; init; } = Priority.Normal;
}

public sealed record AssignWorkTaskRequest
{
    public IReadOnlyList<Guid> UserIds { get; init; } = Array.Empty<Guid>();
    public ResponsibilityType ResponsibilityType { get; init; } = ResponsibilityType.Owner;
}

public sealed record ChangeWorkTaskStatusRequest
{
    public WorkTaskStatus TargetStatus { get; init; }

    /// <summary>
    /// Required when the task is sent to OnHold. Prefer POST /tasks/{id}/return-higher, which records
    /// the reason and the actor in the task history.
    /// </summary>
    public string? Reason { get; init; }
}

public sealed record ReturnTaskRequest
{
    /// <summary>Mandatory explanation of why the task goes back to a higher level.</summary>
    public string Reason { get; init; } = string.Empty;
}

public sealed record ResumeTaskRequest
{
    /// <summary>Optional instruction for the assignees when the task returns to work.</summary>
    public string? Note { get; init; }
}

public sealed record SetTaskProgressRequest
{
    public int Percentage { get; init; }
}

public sealed class WorkTaskQuery : PageQuery
{
    public WorkTaskStatus? Status { get; init; }
    public Priority? Priority { get; init; }
    public Guid? TeamId { get; init; }
    public Guid? RelatedRequestId { get; init; }
    public bool AssignedToMe { get; init; }
    public bool OverdueOnly { get; init; }
}

public interface IWorkTaskService
{
    Task<PagedResult<WorkTaskListItemDto>> GetListAsync(WorkTaskQuery query, CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> CreateAsync(CreateWorkTaskRequest request, CancellationToken cancellationToken);

    /// <summary>
    /// Builds (without saving) the task that follows an automatic referral. The caller adds the
    /// returned entity in the same unit of work, so the request and its task are committed atomically.
    /// </summary>
    Task<WorkTask> BuildForRequestReferralAsync(
        Guid relatedRequestId,
        string title,
        string? description,
        Guid? teamId,
        Guid? assigneeUserId,
        DateTime startDate,
        DateTime dueDate,
        decimal estimatedHours,
        Priority priority,
        CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> UpdateAsync(Guid id, UpdateWorkTaskRequest request, CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> AssignAsync(Guid id, AssignWorkTaskRequest request, CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> RemoveAssignmentAsync(Guid id, Guid assignmentId, CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> ChangeStatusAsync(
        Guid id,
        ChangeWorkTaskStatusRequest request,
        CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> ReturnToHigherLevelAsync(
        Guid id,
        ReturnTaskRequest request,
        CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> ResumeAsync(
        Guid id,
        ResumeTaskRequest request,
        CancellationToken cancellationToken);

    Task<WorkTaskDetailDto> SetProgressAsync(Guid id, SetTaskProgressRequest request, CancellationToken cancellationToken);
}
