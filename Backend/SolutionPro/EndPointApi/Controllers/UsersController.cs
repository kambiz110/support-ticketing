using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/users")]
[Authorize(Roles = AppRoles.ManagerRoles)]
public class UsersController : ControllerBase
{
    private readonly IUserDirectory _users;
    private readonly ICurrentUserService _currentUser;

    public UsersController(IUserDirectory users, ICurrentUserService currentUser)
    {
        _users = users;
        _currentUser = currentUser;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<UserSummaryDto>>> GetList(
        [FromQuery] UserQuery query,
        CancellationToken cancellationToken) =>
        Ok(await _users.GetUsersAsync(query, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<UserSummaryDto>> GetById(Guid id, CancellationToken cancellationToken) =>
        Ok(await _users.GetByIdAsync(id, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.SystemAdministrator)]
    public async Task<ActionResult<object>> Create(CreateUserRequest request, CancellationToken cancellationToken)
    {
        var id = await _users.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id }, new { id });
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, UpdateUserRequest request, CancellationToken cancellationToken)
    {
        await _users.UpdateAsync(id, request, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/reset-password")]
    [Authorize(Roles = AppRoles.SystemAdministrator)]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        await _users.ResetPasswordAsync(id, request.NewPassword, cancellationToken);
        return NoContent();
    }
}

public sealed record ResetPasswordRequest
{
    public string NewPassword { get; init; } = string.Empty;
}
