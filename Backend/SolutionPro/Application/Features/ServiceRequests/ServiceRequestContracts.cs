using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Application.Features.ServiceRequests;

public record ServiceRequestListItemDto
{
    public Guid Id { get; init; }
    public string RequestNumber { get; init; } = string.Empty;
    public string Subject { get; init; } = string.Empty;
    public ServiceRequestStatus Status { get; init; }
    public Priority Priority { get; init; }
    public Guid ServiceCategoryId { get; init; }
    public string ServiceCategoryName { get; init; } = string.Empty;
    public string ServiceTypeName { get; init; } = string.Empty;
    public Guid RequesterId { get; init; }
    public string RequesterName { get; init; } = string.Empty;
    public Guid OrganizationalUnitId { get; init; }
    public string OrganizationalUnitName { get; init; } = string.Empty;
    public DateTime RequestedAt { get; init; }
    public DateTime? RequiredDate { get; init; }
    public string? CurrentAssigneeName { get; init; }
    public DateTime? AssignmentDueAt { get; init; }
    public DateTime? VisitDate { get; init; }
}

public sealed record RequestAssignmentDto
{
    public Guid Id { get; init; }
    public Guid? AssignedToUserId { get; init; }
    public Guid? AssignedToTeamId { get; init; }
    public string AssignedToName { get; init; } = string.Empty;
    public string AssignedByName { get; init; } = string.Empty;
    public DateTime AssignedAt { get; init; }
    public DateTime? DueAt { get; init; }
    public decimal EstimatedHours { get; init; }
    public string? Note { get; init; }
    public DateTime? AcceptedAt { get; init; }
    public DateTime? CompletedAt { get; init; }
    public bool IsCurrent { get; init; }
    public bool IsMandatoryAcceptance { get; init; }
}

public sealed record RequestCommentDto
{
    public Guid Id { get; init; }
    public Guid AuthorUserId { get; init; }
    public string AuthorName { get; init; } = string.Empty;
    public string Body { get; init; } = string.Empty;
    public bool IsInternal { get; init; }
    public DateTime CreatedAt { get; init; }
}

public sealed record RequestHistoryDto
{
    public Guid Id { get; init; }
    public HistoryAction Action { get; init; }
    public ServiceRequestStatus? FromStatus { get; init; }
    public ServiceRequestStatus? ToStatus { get; init; }
    public string PerformedByName { get; init; } = string.Empty;
    public string? Note { get; init; }
    public DateTime CreatedAt { get; init; }
}

public sealed record ServiceRequestDetailDto : ServiceRequestListItemDto
{
    public string Description { get; init; } = string.Empty;
    public DateTime? ResolvedAt { get; init; }
    public DateTime? ClosedAt { get; init; }
    public Guid? CurrentAssignedUserId { get; init; }
    public Guid? CurrentAssignedTeamId { get; init; }
    public decimal EstimatedHours { get; init; }
    public decimal ApprovedHours { get; init; }
    public decimal PendingHours { get; init; }
    public decimal? EffortProgressPercent { get; init; }
    public int CompletionPercentage { get; init; }
    public bool CanAssign { get; init; }
    public bool CanAccept { get; init; }
    public bool CanLogWork { get; init; }
    public bool CanApproveWork { get; init; }
    public bool CanChangeStatus { get; init; }
    public bool CanReturnToHigher { get; init; }
    public bool CanSetVisitDate { get; init; }
    public IReadOnlyList<ServiceRequestStatus> AllowedTargetStatuses { get; init; } =
        Array.Empty<ServiceRequestStatus>();
    public IReadOnlyList<RequestAssignmentDto> Assignments { get; init; } = Array.Empty<RequestAssignmentDto>();
    public IReadOnlyList<RequestCommentDto> Comments { get; init; } = Array.Empty<RequestCommentDto>();
    public IReadOnlyList<RequestHistoryDto> History { get; init; } = Array.Empty<RequestHistoryDto>();
    public IReadOnlyList<Guid> RelatedTaskIds { get; init; } = Array.Empty<Guid>();
}

public sealed record CreateServiceRequestRequest
{
    public string Subject { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public Guid ServiceCategoryId { get; init; }
    public Guid ServiceTypeId { get; init; }
    public Priority Priority { get; init; } = Priority.Normal;
    public DateTime? RequiredDate { get; init; }
    public Guid? OrganizationalUnitId { get; init; }
}

public sealed record AssignServiceRequestRequest
{
    public Guid? AssignedToUserId { get; init; }
    public Guid? AssignedToTeamId { get; init; }
    public DateTime? DueAt { get; init; }
    public decimal EstimatedHours { get; init; }
    public string? Note { get; init; }
    public DateTime? VisitDate { get; init; }
    public bool IsMandatoryAcceptance { get; init; }
}

public sealed record SetServiceRequestVisitDateRequest
{
    public DateTime? VisitDate { get; init; }
}

public sealed record ChangeServiceRequestStatusRequest
{
    public ServiceRequestStatus TargetStatus { get; init; }
    public string? Reason { get; init; }
}

public sealed record AddRequestCommentRequest
{
    public string Body { get; init; } = string.Empty;
    public bool IsInternal { get; init; }
}

public sealed class ServiceRequestQuery : PageQuery
{
    public ServiceRequestStatus? Status { get; init; }
    public Priority? Priority { get; init; }
    public Guid? ServiceCategoryId { get; init; }
    public bool OnlyMine { get; init; }
    public bool OnlyAssignedToMe { get; init; }
    public bool OverdueOnly { get; init; }
}

public interface IServiceRequestService
{
    Task<PagedResult<ServiceRequestListItemDto>> GetListAsync(ServiceRequestQuery query, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> CreateAsync(CreateServiceRequestRequest request, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> AssignAsync(Guid id, AssignServiceRequestRequest request, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> ChangeStatusAsync(
        Guid id,
        ChangeServiceRequestStatusRequest request,
        CancellationToken cancellationToken);

    Task<RequestCommentDto> AddCommentAsync(Guid id, AddRequestCommentRequest request, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> AcceptAsync(Guid id, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> ReturnToHigherLevelAsync(Guid id, string reason, CancellationToken cancellationToken);

    Task<ServiceRequestDetailDto> SetVisitDateAsync(
        Guid id,
        SetServiceRequestVisitDateRequest request,
        CancellationToken cancellationToken);
}
