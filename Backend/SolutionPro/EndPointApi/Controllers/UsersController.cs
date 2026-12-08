using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/users")]
[Authorize(Roles = AppRoles.ManagerRoles)]
public class UsersController : ControllerBase
{
    private readonly IUserDirectory _users;
    private readonly ICurrentUserService _currentUser;
    private readonly ILogger<UsersController> _logger;

    public UsersController(IUserDirectory users, ICurrentUserService currentUser, ILogger<UsersController> logger)
    {
        _users = users;
        _currentUser = currentUser;
        _logger = logger;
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
    public async Task<ActionResult<object>> Create([FromBody] CreateUserRequest request, CancellationToken cancellationToken)
    {
        var id = await _users.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id }, new { id });
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateUserRequest request, CancellationToken cancellationToken)
    {
        // Logged so a rejected save can be traced: it proves the request reached the action
        // (binding succeeded) and shows which fields the client actually sent.
        _logger.LogInformation(
            "Update user {UserId} requested by {CurrentUserId} (roles: {Roles}, isActive: {IsActive})",
            id, _currentUser.UserId, string.Join(",", request.Roles), request.IsActive);

        if (_currentUser.UserId == id && !request.IsActive)
        {
            throw new DomainException("حساب کاربری خودتان را نمی‌توانید غیرفعال کنید.");
        }

        if (!_currentUser.IsInRole(AppRoles.SystemAdministrator))
        {
            var existing = await _users.GetByIdAsync(id, cancellationToken);

            // Only a real deactivation needs the administrator role. An account that is already
            // inactive must stay editable, otherwise every save on it was rejected with 403.
            if (existing.IsActive && !request.IsActive)
            {
                throw new ForbiddenAccessException("غیرفعال‌سازی کاربران فقط توسط مدیر سامانه مجاز است.");
            }

            var requestedRoles = request.Roles.Distinct().OrderBy(r => r).ToArray();
            var currentRoles = existing.Roles.Distinct().OrderBy(r => r).ToArray();

            if (!requestedRoles.SequenceEqual(currentRoles))
            {
                throw new ForbiddenAccessException("تغییر نقش کاربران فقط توسط مدیر سامانه مجاز است.");
            }
        }

        await _users.UpdateAsync(id, request, cancellationToken);
        _logger.LogInformation("Update user {UserId} persisted", id);
        return NoContent();
    }

    [HttpPost("{id:guid}/reset-password")]
    [Authorize(Roles = AppRoles.SystemAdministrator)]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        await _users.ResetPasswordAsync(id, request.NewPassword, cancellationToken);
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.SystemAdministrator)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        if (_currentUser.UserId == id)
        {
            throw new DomainException("حساب کاربری خودتان را نمی‌توانید غیرفعال کنید.");
        }

        await _users.DeactivateAsync(id, cancellationToken);
        return NoContent();
    }
}

public sealed record ResetPasswordRequest
{
    public string NewPassword { get; init; } = string.Empty;
}
