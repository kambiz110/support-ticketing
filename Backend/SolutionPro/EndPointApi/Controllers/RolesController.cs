using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Interfaces;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/roles")]
[Authorize(Roles = AppRoles.SystemAdministrator)]
public class RolesController : ControllerBase
{
    private readonly IUserDirectory _users;

    public RolesController(IUserDirectory users) => _users = users;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<RoleDto>>> GetList(CancellationToken cancellationToken) =>
        Ok(await _users.GetRolesAsync(cancellationToken));

    [HttpPost("{role}/users/{userId:guid}")]
    public async Task<IActionResult> AddUser(string role, Guid userId, CancellationToken cancellationToken)
    {
        await _users.AddToRoleAsync(userId, role, cancellationToken);
        return NoContent();
    }

    [HttpDelete("{role}/users/{userId:guid}")]
    public async Task<IActionResult> RemoveUser(string role, Guid userId, CancellationToken cancellationToken)
    {
        await _users.RemoveFromRoleAsync(userId, role, cancellationToken);
        return NoContent();
    }
}
