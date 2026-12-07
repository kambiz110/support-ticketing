using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Organization;

namespace SolutionPro.Application.Features.Organization;

public class TeamService : ITeamService
{
    private readonly IApplicationDbContext _db;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public TeamService(IApplicationDbContext db, IUserDirectory users, TimeProvider timeProvider)
    {
        _db = db;
        _users = users;
        _timeProvider = timeProvider;
    }

    public async Task<IReadOnlyList<TeamDto>> GetTeamsAsync(bool includeInactive, CancellationToken cancellationToken)
    {
        var teams = await _db.Teams
            .AsNoTracking()
            .Where(t => includeInactive || t.IsActive)
            .OrderBy(t => t.Name)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Code,
                t.Description,
                t.ServiceCategoryId,
                t.IsActive,
                Members = t.Members.Where(m => m.IsActive).Select(m => new { m.Id, m.UserId, m.IsLeader, m.IsActive }).ToList(),
                SkillIds = t.Skills.Select(s => s.SkillId).ToList()
            })
            .ToListAsync(cancellationToken);

        var users = await _users.GetByIdsAsync(
            teams.SelectMany(t => t.Members.Select(m => m.UserId)).Distinct().ToList(),
            cancellationToken);

        return teams.Select(t => new TeamDto
        {
            Id = t.Id,
            Name = t.Name,
            Code = t.Code,
            Description = t.Description,
            ServiceCategoryId = t.ServiceCategoryId,
            IsActive = t.IsActive,
            SkillIds = t.SkillIds,
            Members = t.Members.Select(m => new TeamMemberDto
            {
                Id = m.Id,
                UserId = m.UserId,
                UserFullName = users.TryGetValue(m.UserId, out var user) ? user.FullName : string.Empty,
                IsLeader = m.IsLeader,
                IsActive = m.IsActive
            }).ToList()
        }).ToList();
    }

    public async Task<TeamDto> GetTeamAsync(Guid id, CancellationToken cancellationToken)
    {
        var team = await _db.Teams
            .AsNoTracking()
            .Include(t => t.Members)
            .Include(t => t.Skills)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("گروه تخصصی", id);

        var users = await _users.GetByIdsAsync(
            team.Members.Select(m => m.UserId).Distinct().ToList(),
            cancellationToken);

        return new TeamDto
        {
            Id = team.Id,
            Name = team.Name,
            Code = team.Code,
            Description = team.Description,
            ServiceCategoryId = team.ServiceCategoryId,
            IsActive = team.IsActive,
            SkillIds = team.Skills.Select(s => s.SkillId).ToList(),
            Members = team.Members.Select(m => new TeamMemberDto
            {
                Id = m.Id,
                UserId = m.UserId,
                UserFullName = users.TryGetValue(m.UserId, out var user) ? user.FullName : string.Empty,
                IsLeader = m.IsLeader,
                IsActive = m.IsActive
            }).ToList()
        };
    }

    public async Task<TeamDto> CreateTeamAsync(SaveTeamRequest request, CancellationToken cancellationToken)
    {
        await ValidateTeamAsync(request, null, cancellationToken);

        var team = new Team
        {
            Name = request.Name.Trim(),
            Code = request.Code.Trim(),
            Description = request.Description,
            ServiceCategoryId = request.ServiceCategoryId,
            IsActive = request.IsActive
        };

        foreach (var skillId in request.SkillIds.Distinct())
        {
            team.Skills.Add(new TeamSkill { SkillId = skillId });
        }

        _db.Teams.Add(team);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetTeamAsync(team.Id, cancellationToken);
    }

    public async Task<TeamDto> UpdateTeamAsync(Guid id, SaveTeamRequest request, CancellationToken cancellationToken)
    {
        await ValidateTeamAsync(request, id, cancellationToken);

        var team = await _db.Teams
            .Include(t => t.Skills)
            .FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("گروه تخصصی", id);

        team.Name = request.Name.Trim();
        team.Code = request.Code.Trim();
        team.Description = request.Description;
        team.ServiceCategoryId = request.ServiceCategoryId;
        team.IsActive = request.IsActive;

        var requested = request.SkillIds.Distinct().ToHashSet();
        foreach (var existing in team.Skills.Where(s => !requested.Contains(s.SkillId)).ToList())
        {
            team.Skills.Remove(existing);
        }

        foreach (var skillId in requested.Where(skillId => team.Skills.All(s => s.SkillId != skillId)))
        {
            team.Skills.Add(new TeamSkill { SkillId = skillId });
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetTeamAsync(team.Id, cancellationToken);
    }

    public async Task DeleteTeamAsync(Guid id, CancellationToken cancellationToken)
    {
        var team = await _db.Teams.FirstOrDefaultAsync(t => t.Id == id, cancellationToken)
            ?? throw new NotFoundException("گروه تخصصی", id);

        if (!team.IsActive)
        {
            return;
        }

        // Requests and tasks can reference the team, so deletion is a soft deactivation.
        team.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<TeamMemberDto> AddMemberAsync(
        Guid teamId,
        AddTeamMemberRequest request,
        CancellationToken cancellationToken)
    {
        var team = await _db.Teams.FirstOrDefaultAsync(t => t.Id == teamId, cancellationToken)
            ?? throw new NotFoundException("گروه تخصصی", teamId);

        var user = await _users.GetByIdAsync(request.UserId, cancellationToken);

        var existing = await _db.TeamMembers
            .FirstOrDefaultAsync(m => m.TeamId == teamId && m.UserId == request.UserId, cancellationToken);

        if (existing is { IsActive: true })
        {
            throw new DomainException("این کاربر از قبل عضو گروه است.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var member = existing ?? new TeamMember { TeamId = team.Id, UserId = request.UserId };
        member.IsLeader = request.IsLeader;
        member.JoinedAt = now;
        member.IsActive = true;

        if (existing is null)
        {
            _db.TeamMembers.Add(member);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return new TeamMemberDto
        {
            Id = member.Id,
            UserId = member.UserId,
            UserFullName = user.FullName,
            IsLeader = member.IsLeader,
            IsActive = member.IsActive
        };
    }

    public async Task RemoveMemberAsync(Guid teamId, Guid memberId, CancellationToken cancellationToken)
    {
        var member = await _db.TeamMembers
            .FirstOrDefaultAsync(m => m.Id == memberId && m.TeamId == teamId, cancellationToken)
            ?? throw new NotFoundException("عضویت گروه", memberId);

        // Membership history is retained; the member is deactivated instead of deleted.
        member.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task ValidateTeamAsync(SaveTeamRequest request, Guid? currentId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new DomainException("نام گروه تخصصی الزامی است.");
        }

        if (string.IsNullOrWhiteSpace(request.Code))
        {
            throw new DomainException("کد گروه تخصصی الزامی است.");
        }

        var codeTaken = await _db.Teams
            .AnyAsync(t => t.Code == request.Code.Trim() && (!currentId.HasValue || t.Id != currentId.Value), cancellationToken);

        if (codeTaken)
        {
            throw new DomainException("کد گروه تخصصی تکراری است.");
        }

        if (request.ServiceCategoryId.HasValue)
        {
            var categoryExists = await _db.ServiceCategories
                .AnyAsync(c => c.Id == request.ServiceCategoryId.Value, cancellationToken);
            if (!categoryExists)
            {
                throw new NotFoundException("دسته‌بندی خدمت", request.ServiceCategoryId.Value);
            }
        }

        if (request.SkillIds.Count > 0)
        {
            var known = await _db.Skills.CountAsync(s => request.SkillIds.Contains(s.Id), cancellationToken);
            if (known != request.SkillIds.Distinct().Count())
            {
                throw new DomainException("یک یا چند تخصص انتخاب‌شده معتبر نیست.");
            }
        }
    }
}
