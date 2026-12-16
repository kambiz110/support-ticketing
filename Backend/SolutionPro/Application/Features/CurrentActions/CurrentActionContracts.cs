using SolutionPro.Domain.Enums;

namespace SolutionPro.Application.Features.CurrentActions;

public static class CurrentActionKinds
{
    public const string Request = "request";
    public const string Task = "task";
}

/// <summary>
/// One open request or task the signed-in IT user still has to act on. Status is kept numeric
/// because request and task status enums share numeric values with different meanings.
/// </summary>
public sealed record CurrentActionItemDto
{
    public string Kind { get; init; } = string.Empty;
    public Guid Id { get; init; }
    public string Number { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public int Status { get; init; }
    public Priority Priority { get; init; }
    public DateTime? DueDate { get; init; }
    public bool IsOverdue { get; init; }
    public string? RequesterName { get; init; }
    public string? AssignedTo { get; init; }
    public Guid? RelatedRequestId { get; init; }
    public DateTime CreatedAt { get; init; }
    public int? CompletionPercentage { get; init; }
}

public sealed record CurrentActionsDto
{
    public int TotalCount { get; init; }
    public int RequestCount { get; init; }
    public int TaskCount { get; init; }
    public int OverdueCount { get; init; }
    public IReadOnlyList<CurrentActionItemDto> Items { get; init; } = Array.Empty<CurrentActionItemDto>();
}

public interface ICurrentActionService
{
    /// <summary>
    /// Returns open requests and tasks in the caller's scope. <paramref name="take"/> limits only
    /// the returned items; the summary counts always cover the full set.
    /// </summary>
    Task<CurrentActionsDto> GetCurrentActionsAsync(int? take, CancellationToken cancellationToken);
}
