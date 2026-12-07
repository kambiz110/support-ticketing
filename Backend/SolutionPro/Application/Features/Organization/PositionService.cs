using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Organization;

namespace SolutionPro.Application.Features.Organization;

public class PositionService : IPositionService
{
    private readonly IApplicationDbContext _db;
    public PositionService(IApplicationDbContext db) => _db = db;

    public async Task<IReadOnlyList<PositionDto>> GetPositionsAsync(
        bool includeInactive,
        CancellationToken cancellationToken)
    {
        return await _db.Positions
            .AsNoTracking()
            .Include(p => p.OrganizationalUnit)
            .Where(p => includeInactive || p.IsActive)
            .OrderBy(p => p.Title)
            .Select(p => new PositionDto
            {
                Id = p.Id,
                Title = p.Title,
                OrganizationalUnitId = p.OrganizationalUnitId,
                OrganizationalUnitName = p.OrganizationalUnit != null ? p.OrganizationalUnit.Name : null,
                IsActive = p.IsActive
            })
            .ToListAsync(cancellationToken);
    }

    public async Task<PositionDto> CreatePositionAsync(
        SavePositionRequest request,
        CancellationToken cancellationToken)
    {
        Validate(request);
        await EnsureUnitExistsAsync(request.OrganizationalUnitId, cancellationToken);

        var taken = await _db.Positions.AnyAsync(p => p.Title == request.Title.Trim(), cancellationToken);
        if (taken)
            throw new DomainException("عنوان جایگاه از پیش وجود دارد.");

        var position = new Position
        {
            Title = request.Title.Trim(),
            OrganizationalUnitId = request.OrganizationalUnitId,
            IsActive = request.IsActive
        };
        _db.Positions.Add(position);
        await _db.SaveChangesAsync(cancellationToken);

        var result = await _db.Positions
            .AsNoTracking()
            .Include(p => p.OrganizationalUnit)
            .FirstOrDefaultAsync(p => p.Id == position.Id, cancellationToken)
            ?? throw new NotFoundException("جایگاه", position.Id);

        return new PositionDto
        {
            Id = result.Id,
            Title = result.Title,
            OrganizationalUnitId = result.OrganizationalUnitId,
            OrganizationalUnitName = result.OrganizationalUnit != null ? result.OrganizationalUnit.Name : null,
            IsActive = result.IsActive
        };
    }

    public async Task<PositionDto> UpdatePositionAsync(
        Guid id,
        SavePositionRequest request,
        CancellationToken cancellationToken)
    {
        Validate(request);
        var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == id, cancellationToken)
            ?? throw new NotFoundException("جایگاه", id);

        await EnsureUnitExistsAsync(request.OrganizationalUnitId, cancellationToken);

        var taken = await _db.Positions.AnyAsync(p => p.Title == request.Title.Trim() && p.Id != id, cancellationToken);
        if (taken)
            throw new DomainException("عنوان جایگاه از پیش وجود دارد.");

        position.Title = request.Title.Trim();
        position.OrganizationalUnitId = request.OrganizationalUnitId;
        position.IsActive = request.IsActive;
        await _db.SaveChangesAsync(cancellationToken);

        var result = await _db.Positions
            .AsNoTracking()
            .Include(p => p.OrganizationalUnit)
            .FirstOrDefaultAsync(p => p.Id == position.Id, cancellationToken)
            ?? throw new NotFoundException("جایگاه", position.Id);

        return new PositionDto
        {
            Id = result.Id,
            Title = result.Title,
            OrganizationalUnitId = result.OrganizationalUnitId,
            OrganizationalUnitName = result.OrganizationalUnit != null ? result.OrganizationalUnit.Name : null,
            IsActive = result.IsActive
        };
    }

    public async Task DeletePositionAsync(Guid id, CancellationToken cancellationToken)
    {
        var position = await _db.Positions.FirstOrDefaultAsync(p => p.Id == id, cancellationToken)
            ?? throw new NotFoundException("جایگاه", id);

        // Positions are referenced by user records, so removal is a soft deactivation.
        if (!position.IsActive)
        {
            return;
        }

        position.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static void Validate(SavePositionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
            throw new DomainException("عنوان جایگاه الزامی است.");
    }

    private async Task EnsureUnitExistsAsync(Guid? unitId, CancellationToken cancellationToken)
    {
        if (!unitId.HasValue) return;
        if (!await _db.OrganizationalUnits.AnyAsync(u => u.Id == unitId.Value, cancellationToken))
            throw new NotFoundException("واحد سازمانی", unitId.Value);
    }
}
