using SolutionPro.Application.Common.Models;

namespace SolutionPro.Application.Common.Interfaces;

public sealed record UserSummaryDto
{
    public Guid Id { get; init; }
    public string UserName { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string? PersonnelNumber { get; init; }
    public string? Rank { get; init; }
    public string? Email { get; init; }
    public Guid? OrganizationalUnitId { get; init; }
    public string? OrganizationalUnitName { get; init; }
    public Guid? PositionId { get; init; }
    public string? PositionName { get; init; }
    public bool IsActive { get; init; }
    public IReadOnlyList<string> Roles { get; init; } = Array.Empty<string>();
}

public sealed class UserQuery : PageQuery
{
    public Guid? OrganizationalUnitId { get; init; }
    public string? Role { get; init; }
    public Guid? SkillId { get; init; }
    public bool? IsActive { get; init; }
}

public sealed record CreateUserRequest
{
    public string UserName { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string? PersonnelNumber { get; init; }
    public string? Rank { get; init; }
    public string Password { get; init; } = string.Empty;
    public Guid? OrganizationalUnitId { get; init; }
    public Guid? PositionId { get; init; }
    public List<string> Roles { get; init; } = new();
}

public sealed record UpdateUserRequest
{
    public string FullName { get; init; } = string.Empty;
    public string? PersonnelNumber { get; init; }
    public string? Rank { get; init; }
    public Guid? OrganizationalUnitId { get; init; }
    public Guid? PositionId { get; init; }
    public bool IsActive { get; init; } = true;
    public List<string> Roles { get; init; } = new();
}

public sealed record RoleDto
{
    public string Name { get; init; } = string.Empty;
    public int MemberCount { get; init; }
}

/// <summary>
/// Reads and maintains user accounts. Implemented on top of ASP.NET Core Identity.
/// </summary>
public interface IUserDirectory
{
    Task<PagedResult<UserSummaryDto>> GetUsersAsync(UserQuery query, CancellationToken cancellationToken);

    Task<UserSummaryDto> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<Guid, UserSummaryDto>> GetByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken);

    Task<Guid> CreateAsync(CreateUserRequest request, CancellationToken cancellationToken);

    Task UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken cancellationToken);

    Task DeactivateAsync(Guid id, CancellationToken cancellationToken);

    Task ResetPasswordAsync(Guid id, string newPassword, CancellationToken cancellationToken);

    Task<IReadOnlyList<RoleDto>> GetRolesAsync(CancellationToken cancellationToken);

    Task AddToRoleAsync(Guid userId, string role, CancellationToken cancellationToken);

    Task RemoveFromRoleAsync(Guid userId, string role, CancellationToken cancellationToken);
}
