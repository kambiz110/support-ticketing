using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.Requests;

/// <summary>
/// One referral of a request to a user or a team. Retired assignments stay in place (IsCurrent = false)
/// so the assignment trail is never lost.
/// </summary>
public class RequestAssignment : BaseEntity
{
    public Guid ServiceRequestId { get; set; }
    public ServiceRequest ServiceRequest { get; set; } = null!;

    public Guid? AssignedToUserId { get; set; }
    public Guid? AssignedToTeamId { get; set; }
    public Guid AssignedByUserId { get; set; }

    /// <summary>Estimated person-hours the assignee is expected to spend on this referral.</summary>
    public decimal EstimatedHours { get; set; }

    public DateTime AssignedAt { get; set; }
    public DateTime? DueAt { get; set; }
    public string? Note { get; set; }
    public DateTime? AcceptedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public bool IsCurrent { get; set; } = true;

    /// <summary>When true the assignee must accept the referral and cannot return or reject it.</summary>
    public bool IsMandatoryAcceptance { get; set; }
}

public class RequestComment : BaseEntity
{
    public Guid ServiceRequestId { get; set; }
    public ServiceRequest ServiceRequest { get; set; } = null!;
    public Guid AuthorUserId { get; set; }
    public string Body { get; set; } = string.Empty;

    /// <summary>Internal notes are visible to IT staff only, never to the requester.</summary>
    public bool IsInternal { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class RequestHistory : BaseEntity
{
    public Guid ServiceRequestId { get; set; }
    public ServiceRequest ServiceRequest { get; set; } = null!;
    public HistoryAction Action { get; set; }
    public ServiceRequestStatus? FromStatus { get; set; }
    public ServiceRequestStatus? ToStatus { get; set; }
    public Guid PerformedByUserId { get; set; }
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
}
