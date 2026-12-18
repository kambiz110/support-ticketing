using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.Tasks;

/// <summary>
/// A task/mission. Named WorkTask to avoid a collision with System.Threading.Tasks.Task.
/// A task may exist without any related service request.
/// </summary>
public class WorkTask : AuditableEntity
{
    private WorkTask()
    {
    }

    public string TaskNumber { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }

    public Guid CreatedByUserId { get; set; }
    public Guid? TeamId { get; set; }
    public Guid? ParentTaskId { get; set; }
    public WorkTask? ParentTask { get; set; }
    public ICollection<WorkTask> SubTasks { get; set; } = new List<WorkTask>();
    public Guid? RelatedRequestId { get; set; }

    public DateTime StartDate { get; set; }
    public DateTime DueDate { get; set; }
    public decimal EstimatedHours { get; set; }

    public Priority Priority { get; set; } = Priority.Normal;
    public WorkTaskStatus Status { get; private set; } = WorkTaskStatus.Draft;

    /// <summary>Reported, approved completion percentage (0..100). Never derived from hours.</summary>
    public int CompletionPercentage { get; private set; }

    public byte[]? RowVersion { get; set; }

    public ICollection<TaskAssignment> Assignments { get; set; } = new List<TaskAssignment>();
    public ICollection<WorkLogs.WorkLog> WorkLogs { get; set; } = new List<WorkLogs.WorkLog>();

    /// <summary>Organization policy limits, kept as constants instead of magic numbers.</summary>
    public const decimal MaxEstimatedHours = 10000m;

    public static WorkTask Create(
        string taskNumber,
        string title,
        string? description,
        Guid createdByUserId,
        Guid? teamId,
        Guid? relatedRequestId,
        DateTime startDate,
        DateTime dueDate,
        decimal estimatedHours,
        Priority priority)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            throw new DomainException("عنوان وظیفه الزامی است.");
        }

        ValidateSchedule(startDate, dueDate);
        ValidateHours(estimatedHours);

        return new WorkTask
        {
            TaskNumber = taskNumber,
            Title = title.Trim(),
            Description = description,
            CreatedByUserId = createdByUserId,
            TeamId = teamId,
            RelatedRequestId = relatedRequestId,
            StartDate = startDate,
            DueDate = dueDate,
            EstimatedHours = estimatedHours,
            Priority = priority,
            Status = WorkTaskStatus.Draft
        };
    }

    public void UpdateDetails(
        string title,
        string? description,
        Guid? teamId,
        DateTime startDate,
        DateTime dueDate,
        decimal estimatedHours,
        Priority priority)
    {
        if (Status is WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled)
        {
            throw new DomainException("وظیفه در وضعیت نهایی قابل ویرایش نیست.");
        }

        if (string.IsNullOrWhiteSpace(title))
        {
            throw new DomainException("عنوان وظیفه الزامی است.");
        }

        ValidateSchedule(startDate, dueDate);
        ValidateHours(estimatedHours);

        Title = title.Trim();
        Description = description;
        TeamId = teamId;
        StartDate = startDate;
        DueDate = dueDate;
        EstimatedHours = estimatedHours;
        Priority = priority;
    }

    /// <summary>
    /// Re-points an existing request task at a new team/assignee instead of creating a new task for
    /// every referral. Keeping one task preserves a single performance ledger and work-log history.
    /// </summary>
    public void ApplyReferral(
        Guid? teamId,
        Guid? assigneeUserId,
        Guid assignedByUserId,
        DateTime startDate,
        DateTime dueDate,
        decimal estimatedHours,
        Priority priority,
        DateTime now)
    {
        if (Status is WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled)
        {
            throw new DomainException("وظیفه در وضعیت نهایی قابل ارجاع مجدد نیست.");
        }

        ValidateSchedule(startDate, dueDate);
        ValidateHours(estimatedHours);

        TeamId = teamId;
        StartDate = startDate;
        DueDate = dueDate;
        EstimatedHours = estimatedHours;
        Priority = priority;

        foreach (var assignment in Assignments.Where(a => a.IsActive))
        {
            assignment.IsActive = false;
        }

        if (assigneeUserId.HasValue)
        {
            var existing = Assignments.FirstOrDefault(a => a.UserId == assigneeUserId.Value);
            if (existing is not null)
            {
                existing.AssignedByUserId = assignedByUserId;
                existing.AssignedAt = now;
                existing.ResponsibilityType = ResponsibilityType.Owner;
                existing.IsActive = true;
            }
            else
            {
                Assignments.Add(new TaskAssignment
                {
                    WorkTaskId = Id,
                    UserId = assigneeUserId.Value,
                    AssignedByUserId = assignedByUserId,
                    AssignedAt = now,
                    ResponsibilityType = ResponsibilityType.Owner,
                    IsActive = true
                });
            }
        }

        // A referral always starts a fresh assignment cycle: the new assignee has not accepted yet.
        Status = WorkTaskStatus.Assigned;
    }

    public void EnsureAssigned()
    {
        if (Status == WorkTaskStatus.Draft)
        {
            Status = WorkTaskStatus.Assigned;
        }
    }

    public void AcceptByRequest()
    {
        if (Status is WorkTaskStatus.Draft or WorkTaskStatus.Assigned)
        {
            Status = WorkTaskStatus.Accepted;
        }
    }

    public void StartByRequest()
    {
        if (Status is WorkTaskStatus.Draft or WorkTaskStatus.Assigned or WorkTaskStatus.Accepted)
        {
            Status = WorkTaskStatus.InProgress;
        }
    }

    public void CompleteByRequest()
    {
        if (Status is not (WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled))
        {
            Status = WorkTaskStatus.Completed;
        }
    }

    public void ReopenByRequest()
    {
        if (Status == WorkTaskStatus.Completed)
        {
            Status = WorkTaskStatus.InProgress;
        }
    }

    /// <summary>
    /// Sets the parent task. Cycle detection is completed by the application layer, which can walk the
    /// stored chain; here the obvious self-reference is rejected.
    /// </summary>
    public void SetParent(Guid? parentTaskId)
    {
        if (parentTaskId == Id)
        {
            throw new DomainException("وظیفه نمی‌تواند والد خودش باشد.");
        }

        ParentTaskId = parentTaskId;
    }

    public TaskAssignment AssignUser(Guid userId, Guid assignedByUserId, ResponsibilityType responsibilityType, DateTime now)
    {
        if (Status is WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled)
        {
            throw new DomainException("وظیفه در وضعیت نهایی قابل تخصیص نیست.");
        }

        var existing = Assignments.FirstOrDefault(a => a.UserId == userId && a.IsActive);
        if (existing is not null)
        {
            throw new DomainException("این کاربر از قبل به وظیفه تخصیص یافته است.");
        }

        var assignment = new TaskAssignment
        {
            WorkTaskId = Id,
            UserId = userId,
            AssignedByUserId = assignedByUserId,
            AssignedAt = now,
            ResponsibilityType = responsibilityType,
            IsActive = true
        };

        Assignments.Add(assignment);

        if (Status == WorkTaskStatus.Draft)
        {
            Status = WorkTaskStatus.Assigned;
        }

        return assignment;
    }

    public void RemoveAssignment(Guid taskAssignmentId)
    {
        var assignment = Assignments.SingleOrDefault(a => a.Id == taskAssignmentId)
            ?? throw new DomainException("تخصیص مورد نظر یافت نشد.");

        assignment.IsActive = false;
    }

    public void ChangeStatus(WorkTaskStatus target)
    {
        var allowed = AllowedTransitions.TryGetValue(Status, out var targets) && targets.Contains(target);
        if (!allowed)
        {
            throw new DomainException($"تغییر وضعیت وظیفه از «{Status}» به «{target}» مجاز نیست.");
        }

        Status = target;
    }

    public void SetCompletionPercentage(int percentage)
    {
        if (percentage is < 0 or > 100)
        {
            throw new DomainException("درصد پیشرفت باید بین ۰ تا ۱۰۰ باشد.");
        }

        if (Status is WorkTaskStatus.Cancelled)
        {
            throw new DomainException("وظیفه لغوشده درصد پیشرفت نمی‌گیرد.");
        }

        CompletionPercentage = percentage;

        if (percentage == 100 && Status is WorkTaskStatus.InProgress or WorkTaskStatus.Assigned or WorkTaskStatus.Accepted)
        {
            Status = WorkTaskStatus.Completed;
        }
    }

    private static void ValidateSchedule(DateTime startDate, DateTime dueDate)
    {
        if (dueDate.Date < startDate.Date)
        {
            throw new DomainException("تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.");
        }
    }

    private static void ValidateHours(decimal estimatedHours)
    {
        if (estimatedHours < 0)
        {
            throw new DomainException("نفرساعت تخمینی نمی‌تواند منفی باشد.");
        }

        if (estimatedHours > MaxEstimatedHours)
        {
            throw new DomainException($"نفرساعت تخمینی نمی‌تواند بیش از {MaxEstimatedHours} باشد.");
        }
    }

    private static readonly Dictionary<WorkTaskStatus, WorkTaskStatus[]> AllowedTransitions = new()
    {
        [WorkTaskStatus.Draft] = new[] { WorkTaskStatus.Assigned, WorkTaskStatus.Cancelled },
        [WorkTaskStatus.Assigned] = new[] { WorkTaskStatus.Accepted, WorkTaskStatus.InProgress, WorkTaskStatus.OnHold, WorkTaskStatus.Cancelled },
        [WorkTaskStatus.Accepted] = new[] { WorkTaskStatus.InProgress, WorkTaskStatus.OnHold, WorkTaskStatus.Cancelled },
        [WorkTaskStatus.InProgress] = new[]
        {
            WorkTaskStatus.Blocked, WorkTaskStatus.OnHold, WorkTaskStatus.Completed, WorkTaskStatus.Cancelled
        },
        [WorkTaskStatus.Blocked] = new[] { WorkTaskStatus.InProgress, WorkTaskStatus.OnHold, WorkTaskStatus.Cancelled },
        [WorkTaskStatus.OnHold] = new[] { WorkTaskStatus.InProgress, WorkTaskStatus.Cancelled },
        [WorkTaskStatus.Completed] = new[] { WorkTaskStatus.Verified, WorkTaskStatus.InProgress },
        [WorkTaskStatus.Verified] = Array.Empty<WorkTaskStatus>(),
        [WorkTaskStatus.Cancelled] = Array.Empty<WorkTaskStatus>()
    };
}
