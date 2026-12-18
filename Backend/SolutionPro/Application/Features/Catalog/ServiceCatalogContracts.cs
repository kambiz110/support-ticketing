using SolutionPro.Application.Common.Models;

namespace SolutionPro.Application.Features.Catalog;

public sealed record ServiceTypeDto
{
    public Guid Id { get; init; }
    public Guid ServiceCategoryId { get; init; }
    public string ServiceCategoryName { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? DefaultTeamId { get; init; }
    public bool IsActive { get; init; }
}

public sealed record ServiceCategoryDto
{
    public Guid Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public int SortOrder { get; init; }
    public bool IsActive { get; init; }
    public IReadOnlyList<ServiceTypeDto> Types { get; init; } = Array.Empty<ServiceTypeDto>();
}

public sealed record SaveServiceCategoryRequest
{
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public int SortOrder { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed record SaveServiceTypeRequest
{
    public Guid ServiceCategoryId { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Code { get; init; } = string.Empty;
    public string? Description { get; init; }
    public Guid? DefaultTeamId { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed class CategoryQuery : PageQuery
{
    public bool? IsActive { get; init; }

    public bool IncludeTypes { get; init; } = true;

    /// <summary>
    /// When false (default) only active types are attached to a category, so the request form
    /// never offers a retired service type. The catalog admin passes true to see everything.
    /// </summary>
    public bool IncludeInactiveTypes { get; init; }
}

public interface ICatalogService
{
    Task<IReadOnlyList<ServiceCategoryDto>> GetCategoriesAsync(CategoryQuery query, CancellationToken cancellationToken);

    Task<ServiceCategoryDto> CreateCategoryAsync(SaveServiceCategoryRequest request, CancellationToken cancellationToken);

    Task<ServiceCategoryDto> UpdateCategoryAsync(Guid id, SaveServiceCategoryRequest request, CancellationToken cancellationToken);

    Task DeleteCategoryAsync(Guid id, CancellationToken cancellationToken);

    Task<IReadOnlyList<ServiceTypeDto>> GetTypesAsync(Guid? categoryId, CancellationToken cancellationToken);

    Task<ServiceTypeDto> CreateTypeAsync(SaveServiceTypeRequest request, CancellationToken cancellationToken);

    Task<ServiceTypeDto> UpdateTypeAsync(Guid id, SaveServiceTypeRequest request, CancellationToken cancellationToken);

    Task DeleteTypeAsync(Guid id, CancellationToken cancellationToken);
}
