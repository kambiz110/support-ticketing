using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SolutionPro.Domain.Organization;

namespace SolutionPro.Persistence.Context.Configurations;

public class OrganizationalUnitConfiguration : IEntityTypeConfiguration<OrganizationalUnit>
{
    public void Configure(EntityTypeBuilder<OrganizationalUnit> builder)
    {
        builder.ToTable("OrganizationalUnits");
        builder.Property(u => u.Name).HasMaxLength(200).IsRequired();
        builder.Property(u => u.Code).HasMaxLength(30).IsRequired();
        builder.HasIndex(u => u.Code).IsUnique();
        builder.HasIndex(u => u.ParentId);

        builder.HasMany(u => u.Children)
            .WithOne(u => u.Parent)
            .HasForeignKey(u => u.ParentId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class PositionConfiguration : IEntityTypeConfiguration<Position>
{
    public void Configure(EntityTypeBuilder<Position> builder)
    {
        builder.ToTable("Positions");
        builder.Property(p => p.Title).HasMaxLength(150).IsRequired();
        builder.HasOne(p => p.OrganizationalUnit)
            .WithMany()
            .HasForeignKey(p => p.OrganizationalUnitId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}

public class TeamConfiguration : IEntityTypeConfiguration<Team>
{
    public void Configure(EntityTypeBuilder<Team> builder)
    {
        builder.ToTable("Teams");
        builder.Property(t => t.Name).HasMaxLength(150).IsRequired();
        builder.Property(t => t.Code).HasMaxLength(30).IsRequired();
        builder.Property(t => t.Description).HasMaxLength(1000);
        builder.HasIndex(t => t.Code).IsUnique();
        builder.HasIndex(t => t.ServiceCategoryId);
    }
}

public class TeamMemberConfiguration : IEntityTypeConfiguration<TeamMember>
{
    public void Configure(EntityTypeBuilder<TeamMember> builder)
    {
        builder.ToTable("TeamMembers");
        builder.HasOne(m => m.Team)
            .WithMany(t => t.Members)
            .HasForeignKey(m => m.TeamId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(m => new { m.TeamId, m.UserId }).IsUnique();
        builder.HasIndex(m => m.UserId);
    }
}

public class SkillConfiguration : IEntityTypeConfiguration<Skill>
{
    public void Configure(EntityTypeBuilder<Skill> builder)
    {
        builder.ToTable("Skills");
        builder.Property(s => s.Name).HasMaxLength(150).IsRequired();
        builder.HasIndex(s => s.Name).IsUnique();
    }
}

public class UserSkillConfiguration : IEntityTypeConfiguration<UserSkill>
{
    public void Configure(EntityTypeBuilder<UserSkill> builder)
    {
        builder.ToTable("UserSkills");
        builder.HasOne(s => s.Skill)
            .WithMany()
            .HasForeignKey(s => s.SkillId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(s => new { s.UserId, s.SkillId }).IsUnique();
    }
}

public class TeamSkillConfiguration : IEntityTypeConfiguration<TeamSkill>
{
    public void Configure(EntityTypeBuilder<TeamSkill> builder)
    {
        builder.ToTable("TeamSkills");
        builder.HasOne(s => s.Team)
            .WithMany(t => t.Skills)
            .HasForeignKey(s => s.TeamId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(s => s.Skill)
            .WithMany()
            .HasForeignKey(s => s.SkillId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(s => new { s.TeamId, s.SkillId }).IsUnique();
    }
}
