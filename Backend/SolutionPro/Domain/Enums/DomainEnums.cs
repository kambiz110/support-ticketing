namespace SolutionPro.Domain.Enums;

public enum Priority
{
    Low = 1,
    Normal = 2,
    High = 3,
    Critical = 4
}

public enum ServiceRequestStatus
{
    Submitted = 1,
    UnderReview = 2,
    NeedInformation = 3,
    Approved = 4,
    Assigned = 5,
    InProgress = 6,
    OnHold = 7,
    Resolved = 8,
    Rejected = 9,
    Closed = 10,
    Reopened = 11
}

public enum WorkTaskStatus
{
    Draft = 1,
    Assigned = 2,
    Accepted = 3,
    InProgress = 4,
    Blocked = 5,
    OnHold = 6,
    Completed = 7,
    Verified = 8,
    Cancelled = 9
}

public enum WorkLogApprovalStatus
{
    Pending = 1,
    Approved = 2,
    Rejected = 3
}

public enum ResponsibilityType
{
    Owner = 1,
    Collaborator = 2,
    Reviewer = 3
}

public enum HistoryAction
{
    Created = 1,
    Submitted = 2,
    Reviewed = 3,
    InformationRequested = 4,
    Approved = 5,
    Rejected = 6,
    Assigned = 7,
    Reassigned = 8,
    Accepted = 9,
    Started = 10,
    PutOnHold = 11,
    Resolved = 12,
    Closed = 13,
    Reopened = 14,
    Commented = 15,
    StatusChanged = 16,
    WorkLogged = 17,
    WorkLogApproved = 18,
    WorkLogRejected = 19,
    VisitDateChanged = 20
}

public enum TaskHistoryAction
{
    StatusChanged = 1,
    ReturnedToHigher = 2,
    Resumed = 3,
    AssignmentAdded = 4,
    AssignmentRemoved = 5,
    Referred = 6
}
