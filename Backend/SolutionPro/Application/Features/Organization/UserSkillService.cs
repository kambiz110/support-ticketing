using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Organization;

namespace SolutionPro.Application.Features.Organization;

public class UserSkillService : IUserSkillService
{
    private readonly IApplicationDbContext _db;
    private readonly IUserDirectory _users;
    public UserSkillService(IApplicationDbContext db, IUserDirectory users)
    {
        _db = db;
        _users = users;
    }

    public async Task<IReadOnlyList<UserSkillDto>> GetUserSkillsAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        return await _db.UserSkills
            .AsNoTracking()
            .Include(us => us.Skill)
            .Where(us => us.UserId == userId)
            .Select(us => new UserSkillDto
            {
                Id = us.Id,
                UserId = us.UserId,
                SkillId = us.SkillId,
                SkillName = us.Skill != null ? us.Skill.Name : string.Empty,
                Level = us.Level
            })
            .ToListAsync(cancellationToken);
    }

    public async Task<UserSkillDto> AssignSkillAsync(
        Guid userId,
        SaveUserSkillRequest request,
        CancellationToken cancellationToken)
    {
        // Verify user exists via IUserDirectory (throws NotFoundException if not found).
        await _users.GetByIdAsync(userId, cancellationToken);

        var skillExists = await _db.Skills.AnyAsync(s => s.Id == request.SkillId, cancellationToken);
        if (!skillExists)
            throw new NotFoundException("تخصص", request.SkillId);

        var existing = await _db.UserSkills.FirstOrDefaultAsync(
            us => us.UserId == userId && us.SkillId == request.SkillId,
            cancellationToken);
        if (existing != null)
            throw new DomainException("این کاربر از پیش این تخصص را دارد.");

        if (request.Level < 1 || request.Level > 5)
            throw new DomainException("سطح باید بین ۱ تا ۵ باشد.");

        var userSkill = new UserSkill
        {
            UserId = userId,
            SkillId = request.SkillId,
            Level = request.Level
        };
        _db.UserSkills.Add(userSkill);
        await _db.SaveChangesAsync(cancellationToken);

        var result = await _db.UserSkills
            .AsNoTracking()
            .Include(us => us.Skill)
            .FirstOrDefaultAsync(us => us.Id == userSkill.Id, cancellationToken)
            ?? throw new NotFoundException("مهارت کاربر", userSkill.Id);

        return new UserSkillDto
        {
            Id = result.Id,
            UserId = result.UserId,
            SkillId = result.SkillId,
            SkillName = result.Skill != null ? result.Skill.Name : string.Empty,
            Level = result.Level
        };
    }

    public async Task<UserSkillDto> UpdateLevelAsync(
        Guid userId,
        Guid skillId,
        int level,
        CancellationToken cancellationToken)
    {
        var userSkill = await _db.UserSkills.FirstOrDefaultAsync(us => us.UserId == userId && us.SkillId == skillId, cancellationToken)
            ?? throw new NotFoundException("مهارت کاربر", skillId);

        if (level < 1 || level > 5)
            throw new DomainException("سطح باید بین ۱ تا ۵ باشد.");

        userSkill.Level = level;
        await _db.SaveChangesAsync(cancellationToken);

        var result = await _db.UserSkills
            .AsNoTracking()
            .Include(us => us.Skill)
            .FirstOrDefaultAsync(us => us.Id == userSkill.Id, cancellationToken)
            ?? throw new NotFoundException("مهارت کاربر", userSkill.Id);

        return new UserSkillDto
        {
            Id = result.Id,
            UserId = result.UserId,
            SkillId = result.SkillId,
            SkillName = result.Skill != null ? result.Skill.Name : string.Empty,
            Level = result.Level
        };
    }

    public async Task RemoveSkillAsync(Guid userId, Guid skillId, CancellationToken cancellationToken)
    {
        var userSkill = await _db.UserSkills.FirstOrDefaultAsync(
            us => us.UserId == userId && us.SkillId == skillId,
            cancellationToken)
            ?? throw new NotFoundException("مهارت کاربر", skillId);

        _db.UserSkills.Remove(userSkill);
        await _db.SaveChangesAsync(cancellationToken);
    }
}
