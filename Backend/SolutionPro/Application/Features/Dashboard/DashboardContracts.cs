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
}

public interface IDashboardService
{
    Task<DashboardSummaryDto> GetSummaryAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<WorkloadItemDto>> GetWorkloadAsync(CancellationToken cancellationToken);

    Task<RequestStatisticsDto> GetRequestStatisticsAsync(
        DateTime? fromDate,
        DateTime? toDate,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<TaskEffortReportItemDto>> GetTaskEffortReportAsync(CancellationToken cancellationToken);
}
