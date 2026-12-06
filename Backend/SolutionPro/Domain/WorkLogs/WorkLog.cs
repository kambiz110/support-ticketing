using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;

namespace SolutionPro.Domain.WorkLogs;

/// <summary>
/// A single work session reported by an expert for a task. Approved logs are immutable; corrections
/// are made by a new log so the effort history stays auditable.
/// </summary>
public class WorkLog : AuditableEntity
{
    private WorkLog()
    {
    }

    /// <summary>Organization policy: a single work log may not exceed a 24 hour day.</summary>
    public const decimal MaxHoursPerLog = 24m;

    public Guid WorkTaskId { get; set; }
    public Tasks.WorkTask WorkTask { get; set; } = null!;
    public Guid UserId { get; set; }
    public DateTime WorkDate { get; set; }
    public decimal HoursSpent { get; private set; }
    public string Description { get; set; } = string.Empty;

    /// <summary>Optional completion percentage of the whole task at the time of this log.</summary>
    public int? CompletionPercentage { get; private set; }

    public WorkLogApprovalStatus ApprovalStatus { get; private set; } = WorkLogApprovalStatus.Pending;
    public Guid? ApprovedByUserId { get; private set; }
    public DateTime? ApprovedAt { get; private set; }
    public string? RejectionReason { get; private set; }

    public byte[]? RowVersion { get; set; }

    public static WorkLog Create(
        Guid workTaskId,
        Guid userId,
        DateTime workDate,
        decimal hoursSpent,
        string description,
        int? completionPercentage,
        DateTime now)
    {
        ValidateHours(hoursSpent);
        ValidatePercentage(completionPercentage);

        if (workDate.Date > now.Date)
        {
            throw new DomainException("تاریخ کارکرد نمی‌تواند در آینده باشد.");
        }

        if (string.IsNullOrWhiteSpace(description))
        {
            throw new DomainException("شرح کارکرد الزامی است.");
        }

        return new WorkLog
        {
            WorkTaskId = workTaskId,
            UserId = userId,
            WorkDate = workDate.Date,
            HoursSpent = hoursSpent,
            Description = description.Trim(),
            CompletionPercentage = completionPercentage,
            ApprovalStatus = WorkLogApprovalStatus.Pending
        };
    }

    public void Approve(Guid approvedByUserId, DateTime now)
    {
        if (ApprovalStatus != WorkLogApprovalStatus.Pending)
        {
            throw new DomainException("فقط گزارش کارکرد در انتظار تأیید قابل تأیید است.");
        }

        ApprovalStatus = WorkLogApprovalStatus.Approved;
        ApprovedByUserId = approvedByUserId;
        ApprovedAt = now;
        RejectionReason = null;
    }

    public void Reject(Guid approvedByUserId, string reason, DateTime now)
    {
        if (ApprovalStatus != WorkLogApprovalStatus.Pending)
        {
            throw new DomainException("فقط گزارش کارکرد در انتظار تأیید قابل رد است.");
        }

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("رد گزارش کارکرد نیازمند ثبت دلیل است.");
        }

        ApprovalStatus = WorkLogApprovalStatus.Rejected;
        ApprovedByUserId = approvedByUserId;
        ApprovedAt = now;
        RejectionReason = reason.Trim();
    }

    /// <summary>Only a pending log may be edited; approved/rejected logs are historical records.</summary>
    public void Update(DateTime workDate, decimal hoursSpent, string description, int? completionPercentage, DateTime now)
    {
        if (ApprovalStatus == WorkLogApprovalStatus.Approved)
        {
            throw new DomainException("گزارش تأییدشده قابل ویرایش نیست؛ برای اصلاح، گزارش جدید ثبت کنید.");
        }

        ValidateHours(hoursSpent);
        ValidatePercentage(completionPercentage);

        if (workDate.Date > now.Date)
        {
            throw new DomainException("تاریخ کارکرد نمی‌تواند در آینده باشد.");
        }

        WorkDate = workDate.Date;
        HoursSpent = hoursSpent;
        Description = description.Trim();
        CompletionPercentage = completionPercentage;
        ApprovalStatus = WorkLogApprovalStatus.Pending;
        ApprovedByUserId = null;
        ApprovedAt = null;
        RejectionReason = null;
    }

    private static void ValidateHours(decimal hoursSpent)
    {
        if (hoursSpent <= 0)
        {
            throw new DomainException("نفرساعت ثبت‌شده باید بزرگ‌تر از صفر باشد.");
        }

        if (hoursSpent > MaxHoursPerLog)
        {
            throw new DomainException($"نفرساعت یک گزارش نمی‌تواند بیش از {MaxHoursPerLog} ساعت باشد.");
        }
    }

    private static void ValidatePercentage(int? percentage)
    {
        if (percentage is < 0 or > 100)
        {
            throw new DomainException("درصد پیشرفت باید بین ۰ تا ۱۰۰ باشد.");
        }
    }
}
