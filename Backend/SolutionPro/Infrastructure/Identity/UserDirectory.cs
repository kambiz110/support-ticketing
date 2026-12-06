using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;
using SolutionPro.Persistence.Context;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Infrastructure.Identity;

public class UserDirectory : IUserDirectory
{
    private readonly AppDbContext _db;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly TimeProvider _timeProvider;

    public UserDirectory(AppDbContext db, UserManager<ApplicationUser> userManager, TimeProvider timeProvider)
    {
        _db = db;
        _userManager = userManager;
        _timeProvider = timeProvider;
    }

    public async Task<PagedResult<UserSummaryDto>> GetUsersAsync(UserQuery query, CancellationToken cancellationToken)
    {
        var users = _db.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            users = users.Where(u => u.FullName.Contains(search) ||
                                     (u.UserName != null && u.UserName.Contains(search)));
        }

        if (query.OrganizationalUnitId.HasValue)
        {
            users = users.Where(u => u.OrganizationalUnitId == query.OrganizationalUnitId.Value);
        }

        if (query.IsActive.HasValue)
        {
            users = users.Where(u => u.IsActive == query.IsActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Role))
        {
            var usersInRole = await _userManager.GetUsersInRoleAsync(query.Role);
            var ids = usersInRole.Select(u => u.Id).ToList();
            users = users.Where(u => ids.Contains(u.Id));
        }

        var totalCount = await users.CountAsync(cancellationToken);

        var page = await users
            .OrderBy(u => u.FullName)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(u => new
            {
                u.Id,
                u.UserName,
                u.FullName,
                u.Email,
                u.OrganizationalUnitId,
                UnitName = _db.OrganizationalUnits
                    .Where(o => o.Id == u.OrganizationalUnitId)
                    .Select(o => o.Name)
                    .FirstOrDefault(),
                u.PositionId,
                PositionName = _db.Positions
                    .Where(p => p.Id == u.PositionId)
                    .Select(p => p.Title)
                    .FirstOrDefault(),
                u.IsActive
            })
            .ToListAsync(cancellationToken);

        var items = new List<UserSummaryDto>(page.Count);
        foreach (var user in page)
        {
            var roles = await GetRolesForUserAsync(user.Id, cancellationToken);

            items.Add(new UserSummaryDto
            {
                Id = user.Id,
                UserName = user.UserName ?? string.Empty,
                FullName = user.FullName,
                Email = user.Email,
                OrganizationalUnitId = user.OrganizationalUnitId,
                OrganizationalUnitName = user.UnitName,
                PositionId = user.PositionId,
                PositionName = user.PositionName,
                IsActive = user.IsActive,
                Roles = roles
            });
        }

        return new PagedResult<UserSummaryDto>
        {
            Items = items,
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<UserSummaryDto> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, cancellationToken)
            ?? throw new NotFoundException("کاربر", id);

        var unitName = user.OrganizationalUnitId.HasValue
            ? await _db.OrganizationalUnits.Where(o => o.Id == user.OrganizationalUnitId).Select(o => o.Name)
                .FirstOrDefaultAsync(cancellationToken)
            : null;
        var positionName = user.PositionId.HasValue
            ? await _db.Positions.Where(p => p.Id == user.PositionId).Select(p => p.Title)
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        return new UserSummaryDto
        {
            Id = user.Id,
            UserName = user.UserName ?? string.Empty,
            FullName = user.FullName,
            Email = user.Email,
            OrganizationalUnitId = user.OrganizationalUnitId,
            OrganizationalUnitName = unitName,
            PositionId = user.PositionId,
            PositionName = positionName,
            IsActive = user.IsActive,
            Roles = await GetRolesForUserAsync(user.Id, cancellationToken)
        };
    }

    public async Task<IReadOnlyDictionary<Guid, UserSummaryDto>> GetByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return new Dictionary<Guid, UserSummaryDto>();
        }

        var users = await _db.Users
            .AsNoTracking()
            .Where(u => ids.Contains(u.Id))
            .Select(u => new UserSummaryDto
            {
                Id = u.Id,
                UserName = u.UserName ?? string.Empty,
                FullName = u.FullName,
                Email = u.Email,
                OrganizationalUnitId = u.OrganizationalUnitId,
                IsActive = u.IsActive
            })
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        return users;
    }

    public async Task<Guid> CreateAsync(CreateUserRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrWhiteSpace(request.FullName))
        {
            throw new DomainException("نام کاربری و نام کامل الزامی است.");
        }

        await EnsureUnitExistsAsync(request.OrganizationalUnitId, cancellationToken);

        var user = new ApplicationUser
        {
            UserName = request.UserName.Trim(),
            Email = request.Email,
            FullName = request.FullName.Trim(),
            OrganizationalUnitId = request.OrganizationalUnitId,
            PositionId = request.PositionId,
            IsActive = true,
            CreatedAt = _timeProvider.GetUtcNow().UtcDateTime
        };

        var result = await _userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            throw new DomainException(string.Join(" ", result.Errors.Select(e => e.Description)));
        }

        if (request.Roles.Count > 0)
        {
            await _userManager.AddToRolesAsync(user, request.Roles);
        }

        return user.Id;
    }

    public async Task UpdateAsync(Guid id, UpdateUserRequest request, CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(id.ToString())
            ?? throw new NotFoundException("کاربر", id);

        if (string.IsNullOrWhiteSpace(request.FullName))
        {
            throw new DomainException("نام کامل الزامی است.");
        }

        await EnsureUnitExistsAsync(request.OrganizationalUnitId, cancellationToken);

        user.FullName = request.FullName.Trim();
        user.Email = request.Email;
        user.OrganizationalUnitId = request.OrganizationalUnitId;
        user.PositionId = request.PositionId;
        user.IsActive = request.IsActive;

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            throw new DomainException(string.Join(" ", result.Errors.Select(e => e.Description)));
        }

        var currentRoles = await _userManager.GetRolesAsync(user);
        var requestedRoles = request.Roles.Distinct().ToList();

        var toRemove = currentRoles.Except(requestedRoles).ToList();
        if (toRemove.Count > 0)
        {
            await _userManager.RemoveFromRolesAsync(user, toRemove);
        }

        var toAdd = requestedRoles.Except(currentRoles).ToList();
        if (toAdd.Count > 0)
        {
            await _userManager.AddToRolesAsync(user, toAdd);
        }
    }

    public async Task ResetPasswordAsync(Guid id, string newPassword, CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(id.ToString())
            ?? throw new NotFoundException("کاربر", id);

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);
        var result = await _userManager.ResetPasswordAsync(user, token, newPassword);

        if (!result.Succeeded)
        {
            throw new DomainException(string.Join(" ", result.Errors.Select(e => e.Description)));
        }
    }

    private async Task<IReadOnlyList<string>> GetRolesForUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        return user is null ? Array.Empty<string>() : (await _userManager.GetRolesAsync(user)).ToList();
    }

    private async Task EnsureUnitExistsAsync(Guid? unitId, CancellationToken cancellationToken)
    {
        if (!unitId.HasValue)
        {
            return;
        }

        var exists = await _db.OrganizationalUnits.AnyAsync(u => u.Id == unitId.Value, cancellationToken);
        if (!exists)
        {
            throw new NotFoundException("واحد سازمانی", unitId.Value);
        }
    }
}
