using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.Requests;

/// <summary>
/// A service request raised by an organizational unit and routed through the IT department.
/// All status changes must go through the methods below; the allowed transitions are enforced here.
/// </summary>
public class ServiceRequest : AuditableEntity
{
    public string RequestNumber { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;

    public Guid RequesterId { get; set; }
    public Guid OrganizationalUnitId { get; set; }
    public Guid ServiceCategoryId { get; set; }
    public Guid ServiceTypeId { get; set; }

    public Priority Priority { get; set; } = Priority.Normal;
    public ServiceRequestStatus Status { get; private set; } = ServiceRequestStatus.Submitted;

    public DateTime RequestedAt { get; private set; }
    public DateTime? RequiredDate { get; set; }
    public DateTime? ResolvedAt { get; private set; }
    public DateTime? ClosedAt { get; private set; }

    /// <summary>Concurrency token; guards against two reviewers changing the same request at once.</summary>
    public byte[]? RowVersion { get; set; }

    public ICollection<RequestAssignment> Assignments { get; set; } = new List<RequestAssignment>();
    public ICollection<RequestComment> Comments { get; set; } = new List<RequestComment>();
    public ICollection<RequestHistory> History { get; set; } = new List<RequestHistory>();

    private static readonly Dictionary<ServiceRequestStatus, ServiceRequestStatus[]> AllowedTransitions = new()
    {
        [ServiceRequestStatus.Submitted] = new[] { ServiceRequestStatus.UnderReview, ServiceRequestStatus.Rejected },
        [ServiceRequestStatus.UnderReview] = new[]
        {
            ServiceRequestStatus.NeedInformation, ServiceRequestStatus.Approved, ServiceRequestStatus.Rejected
        },
        [ServiceRequestStatus.NeedInformation] = new[] { ServiceRequestStatus.UnderReview, ServiceRequestStatus.Rejected },
        [ServiceRequestStatus.Approved] = new[] { ServiceRequestStatus.Assigned, ServiceRequestStatus.OnHold },
        [ServiceRequestStatus.Assigned] = new[] { ServiceRequestStatus.InProgress, ServiceRequestStatus.OnHold },
        [ServiceRequestStatus.InProgress] = new[]
        {
            ServiceRequestStatus.OnHold, ServiceRequestStatus.Resolved, ServiceRequestStatus.Assigned
        },
        [ServiceRequestStatus.OnHold] = new[] { ServiceRequestStatus.InProgress, ServiceRequestStatus.Assigned },
        [ServiceRequestStatus.Resolved] = new[] { ServiceRequestStatus.Closed, ServiceRequestStatus.Reopened },
        [ServiceRequestStatus.Rejected] = new[] { ServiceRequestStatus.Reopened },
        [ServiceRequestStatus.Closed] = new[] { ServiceRequestStatus.Reopened },
        [ServiceRequestStatus.Reopened] = new[] { ServiceRequestStatus.UnderReview, ServiceRequestStatus.InProgress }
    };

    public static ServiceRequest Create(
        string requestNumber,
        string subject,
        string description,
        Guid requesterId,
        Guid organizationalUnitId,
        Guid serviceCategoryId,
        Guid serviceTypeId,
        Priority priority,
        DateTime? requiredDate,
        DateTime now)
    {
        if (string.IsNullOrWhiteSpace(subject))
        {
            throw new DomainException("موضوع درخواست الزامی است.");
        }

        if (requiredDate.HasValue && requiredDate.Value.Date < now.Date)
        {
            throw new DomainException("تاریخ مورد نیاز نمی‌تواند قبل از تاریخ ثبت درخواست باشد.");
        }

        return new ServiceRequest
        {
            RequestNumber = requestNumber,
            Subject = subject.Trim(),
            Description = description,
            RequesterId = requesterId,
            OrganizationalUnitId = organizationalUnitId,
            ServiceCategoryId = serviceCategoryId,
            ServiceTypeId = serviceTypeId,
            Priority = priority,
            RequiredDate = requiredDate,
            RequestedAt = now,
            Status = ServiceRequestStatus.Submitted
        };
    }

    /// <summary>
    /// Transitions the request to <paramref name="target"/> when the move is allowed and applies
    /// the side effects that belong to that move (timestamps, rejection reason, closure).
    /// </summary>
    public void TransitionTo(ServiceRequestStatus target, Guid performedBy, DateTime now, string? reason = null)
    {
        if (!AllowedTransitions.TryGetValue(Status, out var allowed) || !allowed.Contains(target))
        {
            throw new DomainException($"تغییر وضعیت از «{Status}» به «{target}» مجاز نیست.");
        }

        if (target == ServiceRequestStatus.Rejected && string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("رد درخواست بدون ثبت دلیل مجاز نیست.");
        }

        if (target == ServiceRequestStatus.Reopened && string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("بازگشایی درخواست نیازمند ثبت دلیل است.");
        }

        var previous = Status;
        Status = target;

        switch (target)
        {
            case ServiceRequestStatus.Resolved:
                ResolvedAt = now;
                break;
            case ServiceRequestStatus.Closed:
                ClosedAt = now;
                break;
            case ServiceRequestStatus.Reopened:
                ResolvedAt = null;
                ClosedAt = null;
                break;
            case ServiceRequestStatus.InProgress:
                if (ResolvedAt.HasValue)
                {
                    ResolvedAt = null;
                }
                break;
        }

        History.Add(new RequestHistory
        {
            ServiceRequestId = Id,
            Action = MapAction(target),
            FromStatus = previous,
            ToStatus = target,
            PerformedByUserId = performedBy,
            Note = reason,
            CreatedAt = now
        });
    }

    /// <summary>
    /// Records an assignment. The previous current assignment is retired but never deleted so the
    /// referral trail stays complete.
    /// </summary>
    public RequestAssignment Assign(
        Guid assignedBy,
        Guid? assignedToUserId,
        Guid? assignedToTeamId,
        DateTime? dueAt,
        string? note,
        DateTime now)
    {
        if (assignedToUserId is null && assignedToTeamId is null)
        {
            throw new DomainException("ارجاع باید به یک کارشناس یا یک گروه تخصصی باشد.");
        }

        if (dueAt.HasValue && dueAt.Value.Date < now.Date)
        {
            throw new DomainException("مهلت ارجاع نمی‌تواند قبل از تاریخ ارجاع باشد.");
        }

        foreach (var current in Assignments.Where(a => a.IsCurrent))
        {
            current.IsCurrent = false;
        }

        var assignment = new RequestAssignment
        {
            ServiceRequestId = Id,
            AssignedToUserId = assignedToUserId,
            AssignedToTeamId = assignedToTeamId,
            AssignedByUserId = assignedBy,
            AssignedAt = now,
            DueAt = dueAt,
            Note = note,
            IsCurrent = true
        };

        Assignments.Add(assignment);

        History.Add(new RequestHistory
        {
            ServiceRequestId = Id,
            Action = Assignments.Count == 1 ? HistoryAction.Assigned : HistoryAction.Reassigned,
            FromStatus = Status,
            ToStatus = Status,
            PerformedByUserId = assignedBy,
            Note = note,
            CreatedAt = now
        });

        return assignment;
    }

    public void AcceptAssignment(Guid userId, DateTime now)
    {
        var current = Assignments.SingleOrDefault(a => a.IsCurrent && (a.AssignedToUserId == userId || a.AssignedToTeamId != null))
            ?? throw new DomainException("ارجاع جاری برای این کاربر یافت نشد.");

        current.AcceptedAt = now;

        if (Status == ServiceRequestStatus.Assigned)
        {
            TransitionTo(ServiceRequestStatus.InProgress, userId, now);
        }
    }

    private static HistoryAction MapAction(ServiceRequestStatus target) => target switch
    {
        ServiceRequestStatus.UnderReview => HistoryAction.Reviewed,
        ServiceRequestStatus.NeedInformation => HistoryAction.InformationRequested,
        ServiceRequestStatus.Approved => HistoryAction.Approved,
        ServiceRequestStatus.Rejected => HistoryAction.Rejected,
        ServiceRequestStatus.Assigned => HistoryAction.Assigned,
        ServiceRequestStatus.InProgress => HistoryAction.Started,
        ServiceRequestStatus.OnHold => HistoryAction.PutOnHold,
        ServiceRequestStatus.Resolved => HistoryAction.Resolved,
        ServiceRequestStatus.Closed => HistoryAction.Closed,
        ServiceRequestStatus.Reopened => HistoryAction.Reopened,
        _ => HistoryAction.StatusChanged
    };
}
