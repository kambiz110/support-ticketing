using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.Organization;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/organizational-units")]
[Authorize]
public class OrganizationalUnitsController : ControllerBase
{
    private readonly IOrganizationService _organization;

    public OrganizationalUnitsController(IOrganizationService organization) => _organization = organization;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<OrganizationalUnitDto>>> GetTree(
        [FromQuery] bool includeInactive,
        CancellationToken cancellationToken) =>
        Ok(await _organization.GetUnitTreeAsync(includeInactive, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<OrganizationalUnitDto>> Create(
        SaveOrganizationalUnitRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _organization.CreateUnitAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<OrganizationalUnitDto>> Update(
        Guid id,
        SaveOrganizationalUnitRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _organization.UpdateUnitAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _organization.DeleteUnitAsync(id, cancellationToken);
        return NoContent();
    }
}

/// <summary>
/// Anonymous endpoint used by the registration form. It exposes only the names/codes of active
/// organizational units and never requires a token, because registration happens before login.
/// </summary>
[ApiController]
[Route("api/v1/public/organizational-units")]
[AllowAnonymous]
public class PublicOrganizationalUnitsController : ControllerBase
{
    private readonly IOrganizationService _organization;

    public PublicOrganizationalUnitsController(IOrganizationService organization) => _organization = organization;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PublicOrganizationalUnitDto>>> GetActive(
        CancellationToken cancellationToken)
    {
        var tree = await _organization.GetUnitTreeAsync(false, cancellationToken);
        var result = new List<PublicOrganizationalUnitDto>();
        Flatten(tree, result);
        return Ok(result);
    }

    private static void Flatten(
        IEnumerable<OrganizationalUnitDto> nodes,
        ICollection<PublicOrganizationalUnitDto> result)
    {
        foreach (var node in nodes)
        {
            if (node.IsActive)
            {
                result.Add(new PublicOrganizationalUnitDto
                {
                    Id = node.Id,
                    Name = node.Name,
                    Code = node.Code
                });
            }

            Flatten(node.Children, result);
        }
    }
}

[ApiController]
[Route("api/v1/skills")]
[Authorize]
public class SkillsController : ControllerBase
{
    private readonly IOrganizationService _organization;

    public SkillsController(IOrganizationService organization) => _organization = organization;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SkillDto>>> GetList(
        [FromQuery] bool includeInactive,
        CancellationToken cancellationToken) =>
        Ok(await _organization.GetSkillsAsync(includeInactive, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<SkillDto>> Create(SaveSkillRequest request, CancellationToken cancellationToken) =>
        Ok(await _organization.CreateSkillAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<SkillDto>> Update(
        Guid id,
        SaveSkillRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _organization.UpdateSkillAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _organization.DeleteSkillAsync(id, cancellationToken);
        return NoContent();
    }
}

[ApiController]
[Route("api/v1/teams")]
[Authorize(Roles = AppRoles.StaffRoles)]
public class TeamsController : ControllerBase
{
    private readonly ITeamService _teams;

    public TeamsController(ITeamService teams) => _teams = teams;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TeamDto>>> GetList(
        [FromQuery] bool includeInactive,
        CancellationToken cancellationToken) =>
        Ok(await _teams.GetTeamsAsync(includeInactive, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TeamDto>> GetById(Guid id, CancellationToken cancellationToken) =>
        Ok(await _teams.GetTeamAsync(id, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<TeamDto>> Create(SaveTeamRequest request, CancellationToken cancellationToken) =>
        Ok(await _teams.CreateTeamAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<TeamDto>> Update(
        Guid id,
        SaveTeamRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _teams.UpdateTeamAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _teams.DeleteTeamAsync(id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/members")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<TeamMemberDto>> AddMember(
        Guid id,
        AddTeamMemberRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _teams.AddMemberAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}/members/{memberId:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> RemoveMember(Guid id, Guid memberId, CancellationToken cancellationToken)
    {
        await _teams.RemoveMemberAsync(id, memberId, cancellationToken);
        return NoContent();
    }
}
