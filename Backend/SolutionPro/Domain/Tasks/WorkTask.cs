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
    public ICollection<TaskHistory> History { get; set; } = new List<TaskHistory>();

    /// <summary>Statuses from which a task can be returned to a higher level for review.</summary>
    public static bool CanReturnToHigher(WorkTaskStatus status) =>
        status is WorkTaskStatus.Assigned or WorkTaskStatus.Accepted or WorkTaskStatus.InProgress or WorkTaskStatus.Blocked;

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

        var previousStatus = Status;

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
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.Referred,
            FromStatus = previousStatus,
            ToStatus = WorkTaskStatus.Assigned,
            PerformedByUserId = assignedByUserId,
            Note = assigneeUserId.HasValue ? "ارجاع مجدد وظیفه به مسئول جدید" : "ارجاع مجدد وظیفه به گروه",
            CreatedAt = now
        });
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

    public void ReopenByRequest(Guid performedByUserId, DateTime now)
    {
        // A verified task can also belong to a reopened request; both closed states return to work.
        if (Status is not (WorkTaskStatus.Completed or WorkTaskStatus.Verified))
        {
            return;
        }

        var previous = Status;
        Status = WorkTaskStatus.InProgress;
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.StatusChanged,
            FromStatus = previous,
            ToStatus = WorkTaskStatus.InProgress,
            PerformedByUserId = performedByUserId,
            Note = "بازگشایی درخواست مرتبط",
            CreatedAt = now
        });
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
        if (Status is WorkTaskStatus.Completed or WorkTaskStatus.Verified or WorkTaskStatus.Cancelled)
        {
            throw new DomainException("وظیفه در وضعیت نهایی قابل تغییر تخصیص نیست.");
        }

        var assignment = Assignments.SingleOrDefault(a => a.Id == taskAssignmentId)
            ?? throw new DomainException("تخصیص مورد نظر یافت نشد.");

        if (!assignment.IsActive)
        {
            throw new DomainException("این تخصیص از قبل غیرفعال شده است.");
        }

        // An active task must always keep one responsible person; a task paused for higher-level
        // review may be cleared so the manager can replace its assignees before resuming it.
        if (Status is not (WorkTaskStatus.OnHold or WorkTaskStatus.Draft) &&
            Assignments.Count(a => a.IsActive) <= 1)
        {
            throw new DomainException(
                "حداقل یک مسئول فعال باید باقی بماند؛ ابتدا مسئول جدید را اضافه کنید.");
        }

        assignment.IsActive = false;
    }

    public void ChangeStatus(WorkTaskStatus target, Guid? performedByUserId = null, DateTime? now = null, string? note = null)
    {
        var allowed = AllowedTransitions.TryGetValue(Status, out var targets) && targets.Contains(target);
        if (!allowed)
        {
            throw new DomainException($"تغییر وضعیت وظیفه از «{Status}» به «{target}» مجاز نیست.");
        }

        var previous = Status;
        Status = target;

        if (performedByUserId.HasValue)
        {
            History.Add(new TaskHistory
            {
                WorkTaskId = Id,
                Action = TaskHistoryAction.StatusChanged,
                FromStatus = previous,
                ToStatus = target,
                PerformedByUserId = performedByUserId.Value,
                Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
                CreatedAt = now ?? DateTime.UtcNow
            });
        }
    }

    /// <summary>
    /// Returns the task to a higher level for review. The task pauses as a whole for every assignee
    /// (no work logs or status changes) until a supervisor or manager resumes or cancels it. The
    /// reason and the actor are kept in the task history.
    /// </summary>
    public void ReturnToHigherLevel(Guid performedByUserId, string reason, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("ثبت دلیل برای عودت به رده بالاتر الزامی است.");
        }

        if (Status == WorkTaskStatus.OnHold)
        {
            throw new DomainException("این وظیفه از قبل به رده بالاتر عودت داده شده و در انتظار بررسی است.");
        }

        if (!CanReturnToHigher(Status))
        {
            throw new DomainException("وظیفه در وضعیت فعلی قابل عودت به رده بالاتر نیست.");
        }

        var previous = Status;
        Status = WorkTaskStatus.OnHold;
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.ReturnedToHigher,
            FromStatus = previous,
            ToStatus = WorkTaskStatus.OnHold,
            PerformedByUserId = performedByUserId,
            Note = TrimNote(reason),
            CreatedAt = now
        });
    }

    /// <summary>
    /// Pauses a task because its linked request was returned to a higher level. A task that is
    /// already paused or finished is left unchanged.
    /// </summary>
    public void HoldForReview(Guid performedByUserId, string? reason, DateTime now)
    {
        if (!CanReturnToHigher(Status))
        {
            return;
        }

        var previous = Status;
        Status = WorkTaskStatus.OnHold;
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.ReturnedToHigher,
            FromStatus = previous,
            ToStatus = WorkTaskStatus.OnHold,
            PerformedByUserId = performedByUserId,
            Note = string.IsNullOrWhiteSpace(reason) ? "عودت درخواست مرتبط به رده بالاتر" : TrimNote(reason),
            CreatedAt = now
        });
    }

    /// <summary>Resumes a paused task after the higher-level review. Only the OnHold state may resume.</summary>
    public void ResumeFromHold(Guid performedByUserId, string? note, DateTime now)
    {
        if (Status != WorkTaskStatus.OnHold)
        {
            throw new DomainException("فقط وظیفه عودت‌شده به رده بالاتر قابل بازگشت به جریان کار است.");
        }

        Status = WorkTaskStatus.InProgress;
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.Resumed,
            FromStatus = WorkTaskStatus.OnHold,
            ToStatus = WorkTaskStatus.InProgress,
            PerformedByUserId = performedByUserId,
            Note = string.IsNullOrWhiteSpace(note) ? null : TrimNote(note),
            CreatedAt = now
        });
    }

    /// <summary>Resumes a paused task because its linked request resumed.</summary>
    public void ResumeByRequest(Guid performedByUserId, DateTime now)
    {
        if (Status != WorkTaskStatus.OnHold)
        {
            return;
        }

        Status = WorkTaskStatus.InProgress;
        History.Add(new TaskHistory
        {
            WorkTaskId = Id,
            Action = TaskHistoryAction.Resumed,
            FromStatus = WorkTaskStatus.OnHold,
            ToStatus = WorkTaskStatus.InProgress,
            PerformedByUserId = performedByUserId,
            Note = "بازگشت درخواست مرتبط به جریان کار",
            CreatedAt = now
        });
    }

    private static string TrimNote(string note)
    {
        var trimmed = note.Trim();
        return trimmed.Length <= 2000 ? trimmed : trimmed[..2000];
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
