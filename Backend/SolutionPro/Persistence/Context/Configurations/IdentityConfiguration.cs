using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Persistence.Context.Configurations;

public class ApplicationUserConfiguration : IEntityTypeConfiguration<ApplicationUser>
{
    public void Configure(EntityTypeBuilder<ApplicationUser> builder)
    {
        builder.Property(u => u.FullName).HasMaxLength(150).IsRequired();
        builder.Property(u => u.PersonnelNumber).HasMaxLength(20);
        builder.Property(u => u.Rank).HasMaxLength(100);
        builder.Property(u => u.IsActive).HasDefaultValue(true);
        builder.HasIndex(u => u.PersonnelNumber)
            .IsUnique()
            .HasFilter("[PersonnelNumber] IS NOT NULL");
        builder.HasIndex(u => u.OrganizationalUnitId);
        builder.HasIndex(u => u.IsActive);
    }
}
