namespace SolutionPro.Application.Features.Organization;

public sealed record OrganizationalUnitDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public Guid? ParentId { get; init; }
    public bool IsActive { get; init; }
    public IReadOnlyList<OrganizationalUnitDto> Children { get; init; } = Array.Empty<OrganizationalUnitDto>();
}

/// <summary>Minimal unit data exposed anonymously so the registration form can pick a unit.</summary>
public sealed record PublicOrganizationalUnitDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
}

public sealed record SaveOrganizationalUnitRequest
{
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public Guid? ParentId { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed record SkillDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
    public bool IsActive { get; init; }
}

public sealed record SaveSkillRequest
{
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed record TeamMemberDto
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public string UserFullName { get; init; } = string.Empty;
    public bool IsLeader { get; init; }
    public bool IsActive { get; init; }
}

public sealed record TeamDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? ServiceCategoryId { get; init; }
    public bool IsActive { get; init; }
    public IReadOnlyList<TeamMemberDto> Members { get; init; } = Array.Empty<TeamMemberDto>();
    public IReadOnlyList<Guid> SkillIds { get; init; } = Array.Empty<Guid>();
}

public sealed record SaveTeamRequest
{
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? ServiceCategoryId { get; init; }
    public bool IsActive { get; init; } = true;
    public IReadOnlyList<Guid> SkillIds { get; init; } = Array.Empty<Guid>();
}

public sealed record AddTeamMemberRequest
{
    public Guid UserId { get; init; }
    public bool IsLeader { get; init; }
}

public interface IOrganizationService
{
    Task<IReadOnlyList<OrganizationalUnitDto>> GetUnitTreeAsync(bool includeInactive, CancellationToken cancellationToken);

    Task<OrganizationalUnitDto> CreateUnitAsync(SaveOrganizationalUnitRequest request, CancellationToken cancellationToken);

    Task<OrganizationalUnitDto> UpdateUnitAsync(Guid id, SaveOrganizationalUnitRequest request, CancellationToken cancellationToken);

    Task DeleteUnitAsync(Guid id, CancellationToken cancellationToken);

    Task<IReadOnlyList<SkillDto>> GetSkillsAsync(bool includeInactive, CancellationToken cancellationToken);

    Task<SkillDto> CreateSkillAsync(SaveSkillRequest request, CancellationToken cancellationToken);

    Task<SkillDto> UpdateSkillAsync(Guid id, SaveSkillRequest request, CancellationToken cancellationToken);

    Task DeleteSkillAsync(Guid id, CancellationToken cancellationToken);
}

public interface ITeamService
{
    Task<IReadOnlyList<TeamDto>> GetTeamsAsync(bool includeInactive, CancellationToken cancellationToken);

    Task<TeamDto> GetTeamAsync(Guid id, CancellationToken cancellationToken);

    Task<TeamDto> CreateTeamAsync(SaveTeamRequest request, CancellationToken cancellationToken);

    Task<TeamDto> UpdateTeamAsync(Guid id, SaveTeamRequest request, CancellationToken cancellationToken);

    Task DeleteTeamAsync(Guid id, CancellationToken cancellationToken);

    Task<TeamMemberDto> AddMemberAsync(Guid teamId, AddTeamMemberRequest request, CancellationToken cancellationToken);

    Task RemoveMemberAsync(Guid teamId, Guid memberId, CancellationToken cancellationToken);
}
