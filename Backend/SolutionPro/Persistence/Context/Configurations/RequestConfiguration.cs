using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SolutionPro.Domain.Requests;

namespace SolutionPro.Persistence.Context.Configurations;

public class ServiceRequestConfiguration : IEntityTypeConfiguration<ServiceRequest>
{
    public void Configure(EntityTypeBuilder<ServiceRequest> builder)
    {
        builder.ToTable("ServiceRequests");
        builder.Property(r => r.RequestNumber).HasMaxLength(30).IsRequired();
        builder.Property(r => r.Subject).HasMaxLength(200).IsRequired();
        builder.Property(r => r.Description).HasMaxLength(4000).IsRequired();
        builder.Property(r => r.Status).HasConversion<int>();
        builder.Property(r => r.Priority).HasConversion<int>();

        builder.HasIndex(r => r.RequestNumber).IsUnique();
        builder.HasIndex(r => r.Status);
        builder.HasIndex(r => r.RequesterId);
        builder.HasIndex(r => r.RequestedAt);
        builder.HasIndex(r => r.RequiredDate);
        builder.HasIndex(r => r.ServiceTypeId);

        builder.HasMany(r => r.Assignments)
            .WithOne(a => a.ServiceRequest)
            .HasForeignKey(a => a.ServiceRequestId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(r => r.Comments)
            .WithOne(c => c.ServiceRequest)
            .HasForeignKey(c => c.ServiceRequestId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(r => r.History)
            .WithOne(h => h.ServiceRequest)
            .HasForeignKey(h => h.ServiceRequestId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class RequestAssignmentConfiguration : IEntityTypeConfiguration<RequestAssignment>
{
    public void Configure(EntityTypeBuilder<RequestAssignment> builder)
    {
        builder.ToTable("RequestAssignments");
        builder.Property(a => a.Note).HasMaxLength(1000);
        builder.Property(a => a.EstimatedHours).HasPrecision(7, 2).HasDefaultValue(0m);
        builder.HasIndex(a => new { a.ServiceRequestId, a.IsCurrent });
        builder.HasIndex(a => a.AssignedToUserId);
        builder.HasIndex(a => a.AssignedToTeamId);
    }
}

public class RequestCommentConfiguration : IEntityTypeConfiguration<RequestComment>
{
    public void Configure(EntityTypeBuilder<RequestComment> builder)
    {
        builder.ToTable("RequestComments");
        builder.Property(c => c.Body).HasMaxLength(4000).IsRequired();
        builder.HasIndex(c => new { c.ServiceRequestId, c.CreatedAt });
    }
}

public class RequestHistoryConfiguration : IEntityTypeConfiguration<RequestHistory>
{
    public void Configure(EntityTypeBuilder<RequestHistory> builder)
    {
        builder.ToTable("RequestHistory");
        builder.Property(h => h.Action).HasConversion<int>();
        builder.Property(h => h.FromStatus).HasConversion<int?>();
        builder.Property(h => h.ToStatus).HasConversion<int?>();
        builder.Property(h => h.Note).HasMaxLength(2000);
        builder.HasIndex(h => new { h.ServiceRequestId, h.CreatedAt });
    }
}
