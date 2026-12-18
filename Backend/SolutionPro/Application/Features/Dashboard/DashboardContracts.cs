using SolutionPro.Domain.Enums;

namespace SolutionPro.Application.Features.Dashboard;

public sealed record DashboardSummaryDto
{
    public int NewRequests { get; init; }
    public int AwaitingReview { get; init; }
    public int AwaitingAssignment { get; init; }
    public int InProgressRequests { get; init; }
    public int OverdueRequests { get; init; }
    public int MyOpenRequests { get; init; }
    public int ActiveTasks { get; init; }
    public int CompletedTasks { get; init; }
    public int MyActiveTasks { get; init; }
    public int MyOverdueTasks { get; init; }
    public int PendingWorkLogs { get; init; }
    public int MyPendingWorkLogs { get; init; }
    public decimal PlannedHours { get; init; }
    public decimal ApprovedHours { get; init; }
    public decimal PendingApprovalHours { get; init; }
    public IReadOnlyList<RecentRequestItemDto> RecentRequests { get; init; } = Array.Empty<RecentRequestItemDto>();
}

public sealed record RecentRequestItemDto
{
    public Guid Id { get; init; }
    public string RequestNumber { get; init; } = string.Empty;
    public string Subject { get; init; } = string.Empty;
    public ServiceRequestStatus Status { get; init; }
    public Priority Priority { get; init; }
    public DateTime RequestedAt { get; init; }
}

public sealed record WorkloadItemDto
{
    public Guid? UserId { get; init; }
    public Guid? TeamId { get; init; }
    public string Name { get; init; } = string.Empty;
    public int ActiveTasks { get; init; }
    public int OverdueTasks { get; init; }
    public decimal ApprovedHours { get; init; }
}

public sealed record CountByKeyDto
{
    public string Key { get; init; } = string.Empty;
    public int Count { get; init; }
}

public sealed record RequestDeadlineItemDto
{
    public Guid Id { get; init; }
    public string RequestNumber { get; init; } = string.Empty;
    public string Subject { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public DateTime? DueDate { get; init; }
    public bool IsOverdue { get; init; }
    public string? RequesterName { get; init; }
    public string? AssignedTo { get; init; }
}

public sealed record RequestStatisticsDto
{
    public int TotalCount { get; init; }
    public int OpenCount { get; init; }
    public int ClosedCount { get; init; }
    public int OverdueCount { get; init; }
    public double? AverageResolutionHours { get; init; }
    public IReadOnlyList<CountByKeyDto> ByUnit { get; init; } = Array.Empty<CountByKeyDto>();
    public IReadOnlyList<CountByKeyDto> ByCategory { get; init; } = Array.Empty<CountByKeyDto>();
    public IReadOnlyList<CountByKeyDto> ByStatus { get; init; } = Array.Empty<CountByKeyDto>();
    public IReadOnlyList<CountByKeyDto> ByRequester { get; init; } = Array.Empty<CountByKeyDto>();
    public IReadOnlyList<RequestDeadlineItemDto> DueRequests { get; init; } = Array.Empty<RequestDeadlineItemDto>();
}

/// <summary>
/// Option shown in the manager-report user filter. Only active accounts are returned.
/// </summary>
public sealed record ReportUserOptionDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string UserName { get; init; } = string.Empty;
}

public sealed record TaskEffortReportItemDto
{
    public Guid WorkTaskId { get; init; }
    public string TaskNumber { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public decimal EstimatedHours { get; init; }
    public decimal ApprovedHours { get; init; }
    public decimal? DeviationPercent { get; init; }
    public int CompletionPercentage { get; init; }
    public DateTime? DueDate { get; init; }
    public bool IsOverdue { get; init; }
}

public interface IDashboardService
{
    Task<DashboardSummaryDto> GetSummaryAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<WorkloadItemDto>> GetWorkloadAsync(CancellationToken cancellationToken);

    Task<RequestStatisticsDto> GetRequestStatisticsAsync(
        DateTime? fromDate,
        DateTime? toDate,
        ServiceRequestStatus? status,
        Guid? userId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<TaskEffortReportItemDto>> GetTaskEffortReportAsync(
        DateTime? fromDate,
        DateTime? toDate,
        WorkTaskStatus? status,
        Guid? userId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<ReportUserOptionDto>> GetReportUserOptionsAsync(CancellationToken cancellationToken);
}
