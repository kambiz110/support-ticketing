namespace SolutionPro.Application.Features.Organization;

public sealed record PositionDto
{
    public Guid Id { get; init; }
    public string Title { get; init; } = string.Empty;
    public Guid? OrganizationalUnitId { get; init; }
    public string? OrganizationalUnitName { get; init; }
    public bool IsActive { get; init; }
}

public sealed record SavePositionRequest
{
    public string Title { get; init; } = string.Empty;
    public Guid? OrganizationalUnitId { get; init; }
    public bool IsActive { get; init; } = true;
}

public interface IPositionService
{
    Task<IReadOnlyList<PositionDto>> GetPositionsAsync(bool includeInactive, CancellationToken cancellationToken);
    Task<PositionDto> CreatePositionAsync(SavePositionRequest request, CancellationToken cancellationToken);
    Task<PositionDto> UpdatePositionAsync(Guid id, SavePositionRequest request, CancellationToken cancellationToken);

    Task DeletePositionAsync(Guid id, CancellationToken cancellationToken);
}
