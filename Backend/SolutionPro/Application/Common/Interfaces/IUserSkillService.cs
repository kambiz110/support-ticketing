using SolutionPro.Application.Common.Models;

namespace SolutionPro.Application.Common.Interfaces;

public sealed record UserSkillDto
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public Guid SkillId { get; init; }
    public string SkillName { get; init; } = string.Empty;
    public int Level { get; init; }
}

public sealed record SaveUserSkillRequest
{
    public Guid SkillId { get; init; }
    public int Level { get; init; }
}

public sealed record UpdateUserSkillLevelRequest
{
    public int Level { get; init; }
}

public interface IUserSkillService
{
    Task<IReadOnlyList<UserSkillDto>> GetUserSkillsAsync(Guid userId, CancellationToken cancellationToken);
    Task<UserSkillDto> AssignSkillAsync(Guid userId, SaveUserSkillRequest request, CancellationToken cancellationToken);
    Task<UserSkillDto> UpdateLevelAsync(Guid userId, Guid skillId, int level, CancellationToken cancellationToken);
    Task RemoveSkillAsync(Guid userId, Guid skillId, CancellationToken cancellationToken);
}
