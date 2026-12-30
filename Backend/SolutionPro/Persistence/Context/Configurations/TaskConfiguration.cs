using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Tasks;
using SolutionPro.Domain.WorkLogs;

namespace SolutionPro.Persistence.Context.Configurations;

public class WorkTaskConfiguration : IEntityTypeConfiguration<WorkTask>
{
    public void Configure(EntityTypeBuilder<WorkTask> builder)
    {
        builder.ToTable("WorkTasks");
        builder.Property(t => t.TaskNumber).HasMaxLength(30).IsRequired();
        builder.Property(t => t.Title).HasMaxLength(200).IsRequired();
        builder.Property(t => t.Description).HasMaxLength(4000);
        builder.Property(t => t.Status).HasConversion<int>();
        builder.Property(t => t.Priority).HasConversion<int>();
        builder.Property(t => t.EstimatedHours).HasPrecision(7, 2);

        builder.HasIndex(t => t.TaskNumber).IsUnique();
        builder.HasIndex(t => t.Status);
        builder.HasIndex(t => t.DueDate);
        builder.HasIndex(t => t.TeamId);
        builder.HasIndex(t => t.RelatedRequestId);

        builder.HasOne(t => t.ParentTask)
            .WithMany(t => t.SubTasks)
            .HasForeignKey(t => t.ParentTaskId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(t => t.Assignments)
            .WithOne(a => a.WorkTask)
            .HasForeignKey(a => a.WorkTaskId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(t => t.WorkLogs)
            .WithOne(w => w.WorkTask)
            .HasForeignKey(w => w.WorkTaskId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(t => t.History)
            .WithOne(h => h.WorkTask)
            .HasForeignKey(h => h.WorkTaskId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class TaskHistoryConfiguration : IEntityTypeConfiguration<TaskHistory>
{
    public void Configure(EntityTypeBuilder<TaskHistory> builder)
    {
        builder.ToTable("TaskHistories");
        builder.Property(h => h.Action).HasConversion<int>();
        builder.Property(h => h.FromStatus).HasConversion<int?>();
        builder.Property(h => h.ToStatus).HasConversion<int?>();
        builder.Property(h => h.Note).HasMaxLength(2000);
        builder.HasIndex(h => new { h.WorkTaskId, h.CreatedAt });
    }
}

public class TaskAssignmentConfiguration : IEntityTypeConfiguration<TaskAssignment>
{
    public void Configure(EntityTypeBuilder<TaskAssignment> builder)
    {
        builder.ToTable("TaskAssignments");
        builder.Property(a => a.ResponsibilityType).HasConversion<int>();
        builder.HasIndex(a => new { a.WorkTaskId, a.UserId, a.IsActive });
        builder.HasIndex(a => a.UserId);
    }
}

public class WorkLogConfiguration : IEntityTypeConfiguration<WorkLog>
{
    public void Configure(EntityTypeBuilder<WorkLog> builder)
    {
        builder.ToTable("WorkLogs");
        builder.Property(w => w.HoursSpent).HasPrecision(5, 2);
        builder.Property(w => w.Description).HasMaxLength(2000).IsRequired();
        builder.Property(w => w.ApprovalStatus).HasConversion<int>();
        builder.Property(w => w.RejectionReason).HasMaxLength(1000);

        builder.HasIndex(w => new { w.WorkTaskId, w.ApprovalStatus });
        builder.HasIndex(w => new { w.UserId, w.WorkDate });
        builder.HasIndex(w => w.WorkDate);
    }
}
