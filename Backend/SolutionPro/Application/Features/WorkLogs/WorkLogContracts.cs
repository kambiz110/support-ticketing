using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Application.Features.WorkLogs;

public sealed record WorkLogDto
{
    public Guid Id { get; init; }
    public Guid WorkTaskId { get; init; }
    public Guid? ServiceRequestId { get; init; }
    public string TaskNumber { get; init; } = string.Empty;
    public string TaskTitle { get; init; } = string.Empty;
    public Guid UserId { get; init; }
    public string UserFullName { get; init; } = string.Empty;
    public DateTime WorkDate { get; init; }
    public decimal HoursSpent { get; init; }
    public string Description { get; init; } = string.Empty;
    public int? CompletionPercentage { get; init; }
    public WorkLogApprovalStatus ApprovalStatus { get; init; }
    public Guid? ApprovedByUserId { get; init; }
    public string? ApprovedByName { get; init; }
    public DateTime? ApprovedAt { get; init; }
    public string? RejectionReason { get; init; }
    public DateTime CreatedAt { get; init; }
}

public sealed record CreateWorkLogRequest
{
    public Guid WorkTaskId { get; init; }

    /// <summary>
    /// When set, the log is recorded against the request's linked task. This lets a request be used
    /// exactly like a task without exposing the implementation detail of the auto-created task.
    /// </summary>
    public Guid? ServiceRequestId { get; init; }

    public DateTime WorkDate { get; init; }
    public decimal HoursSpent { get; init; }
    public string Description { get; init; } = string.Empty;
    public int? CompletionPercentage { get; init; }
}

public sealed record UpdateWorkLogRequest
{
    public DateTime WorkDate { get; init; }
    public decimal HoursSpent { get; init; }
    public string Description { get; init; } = string.Empty;
    public int? CompletionPercentage { get; init; }
}

public sealed record RejectWorkLogRequest
{
    public string Reason { get; init; } = string.Empty;
}

public sealed class WorkLogQuery : PageQuery
{
    public Guid? WorkTaskId { get; init; }
    public Guid? ServiceRequestId { get; init; }
    public Guid? UserId { get; init; }
    public WorkLogApprovalStatus? ApprovalStatus { get; init; }
    public DateTime? FromDate { get; init; }
    public DateTime? ToDate { get; init; }
    public bool OnlyMine { get; init; }
}

public sealed record TaskEffortSummaryDto
{
    public Guid WorkTaskId { get; init; }
    public decimal EstimatedHours { get; init; }
    public decimal ApprovedHours { get; init; }
    public decimal PendingHours { get; init; }
    public decimal? EffortProgressPercent { get; init; }
    public int CompletionPercentage { get; init; }
}

public interface IWorkLogService
{
    Task<PagedResult<WorkLogDto>> GetListAsync(WorkLogQuery query, CancellationToken cancellationToken);

    Task<WorkLogDto> CreateAsync(CreateWorkLogRequest request, CancellationToken cancellationToken);

    Task<WorkLogDto> UpdateAsync(Guid id, UpdateWorkLogRequest request, CancellationToken cancellationToken);

    Task<WorkLogDto> ApproveAsync(Guid id, CancellationToken cancellationToken);

    Task<WorkLogDto> RejectAsync(Guid id, RejectWorkLogRequest request, CancellationToken cancellationToken);

    Task<TaskEffortSummaryDto> GetTaskSummaryAsync(Guid workTaskId, CancellationToken cancellationToken);
}
