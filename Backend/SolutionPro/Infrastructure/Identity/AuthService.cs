using Microsoft.AspNetCore.Identity;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Infrastructure.Identity;

public class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ITokenService _tokenService;

    public AuthService(UserManager<ApplicationUser> userManager, ITokenService tokenService)
    {
        _userManager = userManager;
        _tokenService = tokenService;
    }

    public async Task<LoginResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrWhiteSpace(request.Password))
        {
            throw new Domain.Common.DomainException("نام کاربری و رمز عبور الزامی است.");
        }

        var user = await _userManager.FindByNameAsync(request.UserName);
        if (user is null || !user.IsActive)
        {
            // Same message for unknown user and inactive account: no account enumeration.
            throw new UnauthorizedAccessException("نام کاربری یا رمز عبور نادرست است.");
        }

        if (await _userManager.IsLockedOutAsync(user))
        {
            throw new UnauthorizedAccessException("حساب کاربری موقتاً قفل شده است. بعداً تلاش کنید.");
        }

        if (!await _userManager.CheckPasswordAsync(user, request.Password))
        {
            await _userManager.AccessFailedAsync(user);
            throw new UnauthorizedAccessException("نام کاربری یا رمز عبور نادرست است.");
        }

        await _userManager.ResetAccessFailedCountAsync(user);

        var roles = await _userManager.GetRolesAsync(user);
        var token = _tokenService.CreateToken(user.Id, user.UserName ?? string.Empty, user.FullName, roles);

        return new LoginResponse
        {
            AccessToken = token.Value,
            ExpiresAtUtc = token.ExpiresAtUtc,
            UserId = user.Id,
            UserName = user.UserName ?? string.Empty,
            FullName = user.FullName,
            Roles = roles.ToList()
        };
    }

    public async Task ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString())
            ?? throw new NotFoundException("کاربر", userId);

        var result = await _userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            throw new Domain.Common.DomainException(
                string.Join(" ", result.Errors.Select(e => Translate(e.Code))));
        }
    }

    private static string Translate(string code) => code switch
    {
        "PasswordMismatch" => "رمز عبور فعلی نادرست است.",
        "PasswordTooShort" => "رمز عبور جدید کوتاه است.",
        "PasswordRequiresDigit" => "رمز عبور جدید باید شامل رقم باشد.",
        "PasswordRequiresLower" => "رمز عبور جدید باید شامل حرف کوچک باشد.",
        "PasswordRequiresUpper" => "رمز عبور جدید باید شامل حرف بزرگ باشد.",
        _ => "تغییر رمز عبور انجام نشد."
    };
}
