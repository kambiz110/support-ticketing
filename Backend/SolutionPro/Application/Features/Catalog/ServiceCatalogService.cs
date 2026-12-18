using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Services;

namespace SolutionPro.Application.Features.Catalog;

public class ServiceCatalogService : ICatalogService
{
    private readonly IApplicationDbContext _db;

    public ServiceCatalogService(IApplicationDbContext db) => _db = db;

    public async Task<IReadOnlyList<ServiceCategoryDto>> GetCategoriesAsync(
        CategoryQuery query,
        CancellationToken cancellationToken)
    {
        var categories = _db.ServiceCategories.AsNoTracking();

        if (query.IsActive.HasValue)
        {
            categories = categories.Where(c => c.IsActive == query.IsActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            categories = categories.Where(c => c.Name.Contains(search) || c.Code.Contains(search));
        }

        var rows = await categories
            .OrderBy(c => c.SortOrder)
            .ThenBy(c => c.Name)
            .Select(c => new { c.Id, c.Name, c.Code, c.Description, c.SortOrder, c.IsActive })
            .ToListAsync(cancellationToken);

        // Types are loaded in a second query and grouped in memory: a nested collection projection
        // would multiply the rows and is harder to keep deterministic.
        var typesByCategory = new Dictionary<Guid, List<ServiceTypeDto>>();
        if (query.IncludeTypes && rows.Count > 0)
        {
            var categoryIds = rows.Select(r => r.Id).ToList();
            var typesQuery = _db.ServiceTypes
                .AsNoTracking()
                .Where(t => categoryIds.Contains(t.ServiceCategoryId));

            // The request form must only offer live service types; the catalog admin opts in to inactive ones.
            if (!query.IncludeInactiveTypes)
            {
                typesQuery = typesQuery.Where(t => t.IsActive);
            }

            var types = await typesQuery
                .OrderBy(t => t.Name)
                .Select(t => new
                {
                    t.Id,
                    t.ServiceCategoryId,
                    t.Name,
                    t.Code,
                    t.Description,
                    t.DefaultTeamId,
                    t.IsActive
                })
                .ToListAsync(cancellationToken);

            typesByCategory = types
                .GroupBy(t => t.ServiceCategoryId)
                .ToDictionary(g => g.Key, g => g.Select(t => new ServiceTypeDto
                {
                    Id = t.Id,
                    ServiceCategoryId = t.ServiceCategoryId,
                    ServiceCategoryName = rows.First(r => r.Id == t.ServiceCategoryId).Name,
                    Name = t.Name,
                    Code = t.Code,
                    Description = t.Description,
                    DefaultTeamId = t.DefaultTeamId,
                    IsActive = t.IsActive
                }).ToList());
        }

        return rows.Select(c => new ServiceCategoryDto
        {
            Id = c.Id,
            Name = c.Name,
            Code = c.Code,
            Description = c.Description,
            SortOrder = c.SortOrder,
            IsActive = c.IsActive,
            Types = typesByCategory.TryGetValue(c.Id, out var list) ? list : Array.Empty<ServiceTypeDto>()
        }).ToList();
    }

    public async Task<ServiceCategoryDto> CreateCategoryAsync(
        SaveServiceCategoryRequest request,
        CancellationToken cancellationToken)
    {
        EnsureCategoryInput(request);

        var codeExists = await _db.ServiceCategories
            .AnyAsync(c => c.Code == request.Code.Trim(), cancellationToken);

        if (codeExists)
        {
            throw new Domain.Common.DomainException("کد دسته‌بندی خدمت تکراری است.");
        }

        var category = new ServiceCategory
        {
            Name = request.Name.Trim(),
            Code = request.Code.Trim(),
            Description = request.Description,
            SortOrder = request.SortOrder,
            IsActive = request.IsActive
        };

        _db.ServiceCategories.Add(category);
        await _db.SaveChangesAsync(cancellationToken);

        return new ServiceCategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Code = category.Code,
            Description = category.Description,
            SortOrder = category.SortOrder,
            IsActive = category.IsActive
        };
    }

    public async Task<ServiceCategoryDto> UpdateCategoryAsync(
        Guid id,
        SaveServiceCategoryRequest request,
        CancellationToken cancellationToken)
    {
        EnsureCategoryInput(request);

        var category = await _db.ServiceCategories
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken)
            ?? throw new NotFoundException("دسته‌بندی خدمت", id);

        var codeTaken = await _db.ServiceCategories
            .AnyAsync(c => c.Code == request.Code.Trim() && c.Id != id, cancellationToken);

        if (codeTaken)
        {
            throw new Domain.Common.DomainException("کد دسته‌بندی خدمت تکراری است.");
        }

        category.Name = request.Name.Trim();
        category.Code = request.Code.Trim();
        category.Description = request.Description;
        category.SortOrder = request.SortOrder;
        category.IsActive = request.IsActive;

        await _db.SaveChangesAsync(cancellationToken);

        return new ServiceCategoryDto
        {
            Id = category.Id,
            Name = category.Name,
            Code = category.Code,
            Description = category.Description,
            SortOrder = category.SortOrder,
            IsActive = category.IsActive
        };
    }

    public async Task DeleteCategoryAsync(Guid id, CancellationToken cancellationToken)
    {
        var category = await _db.ServiceCategories
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken)
            ?? throw new NotFoundException("دسته‌بندی خدمت", id);

        if (!category.IsActive)
        {
            return;
        }

        // An inactive parent with live children is an inconsistent state, so require explicit type deactivation first.
        var hasActiveTypes = await _db.ServiceTypes
            .AnyAsync(t => t.ServiceCategoryId == id && t.IsActive, cancellationToken);

        if (hasActiveTypes)
        {
            throw new Domain.Common.DomainException("ابتدا انواع خدمت فعال این دسته‌بندی را غیرفعال کنید.");
        }

        // Requests may reference the category later, so removal is a soft deactivation.
        category.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ServiceTypeDto>> GetTypesAsync(Guid? categoryId, CancellationToken cancellationToken)
    {
        var types = _db.ServiceTypes.AsNoTracking();

        if (categoryId.HasValue)
        {
            types = types.Where(t => t.ServiceCategoryId == categoryId.Value);
        }

        return await types
            .OrderBy(t => t.Name)
            .Select(t => new ServiceTypeDto
            {
                Id = t.Id,
                ServiceCategoryId = t.ServiceCategoryId,
                ServiceCategoryName = t.ServiceCategory.Name,
                Name = t.Name,
                Code = t.Code,
                Description = t.Description,
                DefaultTeamId = t.DefaultTeamId,
                IsActive = t.IsActive
            })
            .ToListAsync(cancellationToken);
    }

    public async Task<ServiceTypeDto> CreateTypeAsync(SaveServiceTypeRequest request, CancellationToken cancellationToken)
    {
        await EnsureTypeInputAsync(request, null, cancellationToken);

        var type = new ServiceType
        {
            ServiceCategoryId = request.ServiceCategoryId,
            Name = request.Name.Trim(),
            Code = request.Code.Trim(),
            Description = request.Description,
            DefaultTeamId = request.DefaultTeamId,
            IsActive = request.IsActive
        };

        _db.ServiceTypes.Add(type);
        await _db.SaveChangesAsync(cancellationToken);

        return await BuildTypeDtoAsync(type.Id, cancellationToken);
    }

    public async Task<ServiceTypeDto> UpdateTypeAsync(
        Guid id,
        SaveServiceTypeRequest request,
        CancellationToken cancellationToken)
    {
        await EnsureTypeInputAsync(request, id, cancellationToken);

        var type = await _db.ServiceTypes.FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("نوع خدمت", id);

        type.ServiceCategoryId = request.ServiceCategoryId;
        type.Name = request.Name.Trim();
        type.Code = request.Code.Trim();
        type.Description = request.Description;
        type.DefaultTeamId = request.DefaultTeamId;
        type.IsActive = request.IsActive;

        await _db.SaveChangesAsync(cancellationToken);

        return await BuildTypeDtoAsync(type.Id, cancellationToken);
    }

    public async Task DeleteTypeAsync(Guid id, CancellationToken cancellationToken)
    {
        var type = await _db.ServiceTypes.FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("نوع خدمت", id);

        // Requests reference the type, so removal is a soft deactivation.
        if (!type.IsActive)
        {
            return;
        }

        type.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<ServiceTypeDto> BuildTypeDtoAsync(Guid id, CancellationToken cancellationToken) =>
        await _db.ServiceTypes
            .AsNoTracking()
            .Where(t => t.Id == id)
            .Select(t => new ServiceTypeDto
            {
                Id = t.Id,
                ServiceCategoryId = t.ServiceCategoryId,
                ServiceCategoryName = t.ServiceCategory.Name,
                Name = t.Name,
                Code = t.Code,
                Description = t.Description,
                DefaultTeamId = t.DefaultTeamId,
                IsActive = t.IsActive
            })
            .SingleAsync(cancellationToken);

    private static void EnsureCategoryInput(SaveServiceCategoryRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new Domain.Common.DomainException("نام دسته‌بندی خدمت الزامی است.");
        }

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new Domain.Common.DomainException("کد دسته‌بندی خدمت الزامی است.");
        }
    }

    private async Task EnsureTypeInputAsync(SaveServiceTypeRequest request, Guid? currentId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new Domain.Common.DomainException("نام نوع خدمت الزامی است.");
        }

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new Domain.Common.DomainException("کد نوع خدمت الزامی است.");
        }

        var category = await _db.ServiceCategories
            .FirstOrDefaultAsync(c => c.Id == request.ServiceCategoryId, cancellationToken)
            ?? throw new NotFoundException("دسته‌بندی خدمت", request.ServiceCategoryId);

        if (request.IsActive && !category.IsActive)
        {
            throw new Domain.Common.DomainException("برای فعال‌سازی نوع خدمت، ابتدا دسته‌بندی آن را فعال کنید.");
        }

        var codeTaken = await _db.ServiceTypes
            .AnyAsync(t => t.Code == request.Code.Trim() && (!currentId.HasValue || t.Id != currentId.Value), cancellationToken);

        if (codeTaken)
        {
            throw new Domain.Common.DomainException("کد نوع خدمت تکراری است.");
        }

        if (request.DefaultTeamId.HasValue)
        {
            var teamExists = await _db.Teams.AnyAsync(t => t.Id == request.DefaultTeamId.Value, cancellationToken);
            if (!teamExists)
            {
                throw new NotFoundException("گروه تخصصی", request.DefaultTeamId.Value);
            }
        }
    }
}
