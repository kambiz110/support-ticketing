using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Organization;

namespace SolutionPro.Application.Features.Organization;

public class OrganizationService : IOrganizationService
{
    private readonly IApplicationDbContext _db;

    public OrganizationService(IApplicationDbContext db) => _db = db;

    public async Task<IReadOnlyList<OrganizationalUnitDto>> GetUnitTreeAsync(
        bool includeInactive,
        CancellationToken cancellationToken)
    {
        var units = await _db.OrganizationalUnits
            .AsNoTracking()
            .Where(u => includeInactive || u.IsActive)
            .OrderBy(u => u.Name)
            .Select(u => new { u.Id, u.Name, u.Code, u.ParentId, u.IsActive })
            .ToListAsync(cancellationToken);

        var lookup = units.ToLookup(u => u.ParentId);

        IReadOnlyList<OrganizationalUnitDto> Build(Guid? parentId) =>
            lookup[parentId]
                .Select(u => new OrganizationalUnitDto
                {
                    Id = u.Id,
                    Name = u.Name,
                    Code = u.Code,
                    ParentId = u.ParentId,
                    IsActive = u.IsActive,
                    Children = Build(u.Id)
                })
                .ToList();

        return Build(null);
    }

    public async Task<OrganizationalUnitDto> CreateUnitAsync(
        SaveOrganizationalUnitRequest request,
        CancellationToken cancellationToken)
    {
        ValidateUnit(request);

        var codeTaken = await _db.OrganizationalUnits.AnyAsync(u => u.Code == request.Code.Trim(), cancellationToken);
        if (codeTaken)
        {
            throw new DomainException("کد واحد سازمانی تکراری است.");
        }

        if (request.ParentId.HasValue && !await _db.OrganizationalUnits.AnyAsync(u => u.Id == request.ParentId, cancellationToken))
        {
            throw new NotFoundException("واحد سازمانی والد", request.ParentId.Value);
        }

        var unit = new OrganizationalUnit
        {
            Name = request.Name.Trim(),
            Code = request.Code.Trim(),
            ParentId = request.ParentId,
            IsActive = request.IsActive
        };

        _db.OrganizationalUnits.Add(unit);
        await _db.SaveChangesAsync(cancellationToken);

        return new OrganizationalUnitDto
        {
            Id = unit.Id,
            Name = unit.Name,
            Code = unit.Code,
            ParentId = unit.ParentId,
            IsActive = unit.IsActive
        };
    }

    public async Task<OrganizationalUnitDto> UpdateUnitAsync(
        Guid id,
        SaveOrganizationalUnitRequest request,
        CancellationToken cancellationToken)
    {
        ValidateUnit(request);

        var unit = await _db.OrganizationalUnits.FirstOrDefaultAsync(u => u.Id == id, cancellationToken)
            ?? throw new NotFoundException("واحد سازمانی", id);

        if (request.ParentId == id)
        {
            throw new DomainException("واحد سازمانی نمی‌تواند والد خودش باشد.");
        }

        // Walking up from the requested parent must never reach the edited node (cycle guard).
        var parentId = request.ParentId;
        while (parentId.HasValue)
        {
            var ancestor = await _db.OrganizationalUnits
                .AsNoTracking()
                .Where(u => u.Id == parentId.Value)
                .Select(u => new { u.Id, u.ParentId })
                .FirstOrDefaultAsync(cancellationToken)
                ?? throw new NotFoundException("واحد سازمانی والد", parentId.Value);

            if (ancestor.Id == id)
            {
                throw new DomainException("ایجاد حلقه در ساختار سازمانی مجاز نیست.");
            }

            parentId = ancestor.ParentId;
        }

        var codeTaken = await _db.OrganizationalUnits
            .AnyAsync(u => u.Code == request.Code.Trim() && u.Id != id, cancellationToken);
        if (codeTaken)
        {
            throw new DomainException("کد واحد سازمانی تکراری است.");
        }

        unit.Name = request.Name.Trim();
        unit.Code = request.Code.Trim();
        unit.ParentId = request.ParentId;
        unit.IsActive = request.IsActive;

        await _db.SaveChangesAsync(cancellationToken);

        return new OrganizationalUnitDto
        {
            Id = unit.Id,
            Name = unit.Name,
            Code = unit.Code,
            ParentId = unit.ParentId,
            IsActive = unit.IsActive
        };
    }

    public async Task DeleteUnitAsync(Guid id, CancellationToken cancellationToken)
    {
        var unit = await _db.OrganizationalUnits.FirstOrDefaultAsync(u => u.Id == id, cancellationToken)
            ?? throw new NotFoundException("واحد سازمانی", id);

        if (!unit.IsActive)
        {
            return;
        }

        var hasActiveChildren = await _db.OrganizationalUnits
            .AnyAsync(u => u.ParentId == id && u.IsActive, cancellationToken);
        if (hasActiveChildren)
        {
            throw new DomainException("ابتدا واحدهای فرزند را غیرفعال یا منتقل کنید.");
        }

        // Units are referenced by users and positions; retain the row and deactivate it.
        unit.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<SkillDto>> GetSkillsAsync(bool includeInactive, CancellationToken cancellationToken) =>
        await _db.Skills
            .AsNoTracking()
            .Where(s => includeInactive || s.IsActive)
            .OrderBy(s => s.Name)
            .Select(s => new SkillDto
            {
                Id = s.Id,
                Name = s.Name,
                Description = s.Description,
                IsActive = s.IsActive
            })
            .ToListAsync(cancellationToken);

    public async Task<SkillDto> CreateSkillAsync(SaveSkillRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new DomainException("نام تخصص الزامی است.");
        }

        var skill = new Skill
        {
            Name = request.Name.Trim(),
            Description = request.Description,
            IsActive = request.IsActive
        };

        _db.Skills.Add(skill);
        await _db.SaveChangesAsync(cancellationToken);

        return new SkillDto
        {
            Id = skill.Id,
            Name = skill.Name,
            Description = skill.Description,
            IsActive = skill.IsActive
        };
    }

    public async Task<SkillDto> UpdateSkillAsync(Guid id, SaveSkillRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new DomainException("نام تخصص الزامی است.");
        }

        var skill = await _db.Skills.FirstOrDefaultAsync(s => s.Id == id, cancellationToken)
            ?? throw new NotFoundException("تخصص", id);

        skill.Name = request.Name.Trim();
        skill.Description = request.Description;
        skill.IsActive = request.IsActive;

        await _db.SaveChangesAsync(cancellationToken);

        return new SkillDto
        {
            Id = skill.Id,
            Name = skill.Name,
            Description = skill.Description,
            IsActive = skill.IsActive
        };
    }

    public async Task DeleteSkillAsync(Guid id, CancellationToken cancellationToken)
    {
        var skill = await _db.Skills.FirstOrDefaultAsync(s => s.Id == id, cancellationToken)
            ?? throw new NotFoundException("تخصص", id);

        if (!skill.IsActive)
        {
            return;
        }

        // User and team skill links keep their history; the skill itself is deactivated.
        skill.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static void ValidateUnit(SaveOrganizationalUnitRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new DomainException("نام واحد سازمانی الزامی است.");
        }

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new DomainException("کد واحد سازمانی الزامی است.");
        }
    }
}
