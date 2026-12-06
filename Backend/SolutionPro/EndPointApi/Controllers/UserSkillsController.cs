using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Interfaces;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/users/{userId:guid}/skills")]
[Authorize]
public class UserSkillsController : ControllerBase
{
    private readonly IUserSkillService _userSkills;
    public UserSkillsController(IUserSkillService userSkills) => _userSkills = userSkills;

    [HttpGet]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<IReadOnlyList<UserSkillDto>>> GetList(
        Guid userId,
        CancellationToken cancellationToken) =>
        Ok(await _userSkills.GetUserSkillsAsync(userId, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<UserSkillDto>> Assign(
        Guid userId,
        SaveUserSkillRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _userSkills.AssignSkillAsync(userId, request, cancellationToken));

    [HttpPut("{skillId:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<UserSkillDto>> UpdateLevel(
        Guid userId,
        Guid skillId,
        UpdateUserSkillLevelRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _userSkills.UpdateLevelAsync(userId, skillId, request.Level, cancellationToken));

    [HttpDelete("{skillId:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Remove(
        Guid userId,
        Guid skillId,
        CancellationToken cancellationToken)
    {
        await _userSkills.RemoveSkillAsync(userId, skillId, cancellationToken);
        return NoContent();
    }
}
