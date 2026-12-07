using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;

    public AuthController(IAuthService authService, ICurrentUserService currentUser, IUserDirectory users)
    {
        _authService = authService;
        _currentUser = currentUser;
        _users = users;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request, CancellationToken cancellationToken) =>
        Ok(await _authService.LoginAsync(request, cancellationToken));

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Register(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var response = await _authService.RegisterAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, response);
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserSummaryDto>> Me(CancellationToken cancellationToken)
    {
        var userId = _currentUser.UserId
                     ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

        return Ok(await _users.GetByIdAsync(userId, cancellationToken));
    }

    [HttpPost("change-password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var userId = _currentUser.UserId
                     ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

        await _authService.ChangePasswordAsync(userId, request, cancellationToken);
        return NoContent();
    }
}
