using Microsoft.AspNetCore.Identity;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Infrastructure.Identity;

public class AuthService : IAuthService
{
    private const string RegisterFailureMessage = "ثبت‌نام انجام نشد. دوباره تلاش کنید.";
    private const string ChangePasswordFailureMessage = "تغییر رمز عبور انجام نشد. دوباره تلاش کنید.";

    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ITokenService _tokenService;
    private readonly TimeProvider _timeProvider;

    public AuthService(
        UserManager<ApplicationUser> userManager,
        ITokenService tokenService,
        TimeProvider timeProvider)
    {
        _userManager = userManager;
        _tokenService = tokenService;
        _timeProvider = timeProvider;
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

    public async Task<LoginResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) ||
            string.IsNullOrWhiteSpace(request.FullName) ||
            string.IsNullOrWhiteSpace(request.Password))
        {
            throw new Domain.Common.DomainException("نام کاربری، نام کامل و رمز عبور الزامی است.");
        }

        var userName = request.UserName.Trim();

        if (await _userManager.FindByNameAsync(userName) is not null)
        {
            throw new Domain.Common.DomainException("این نام کاربری قبلاً ثبت شده است.");
        }

        var user = new ApplicationUser
        {
            UserName = userName,
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            FullName = request.FullName.Trim(),
            IsActive = true,
            CreatedAt = _timeProvider.GetUtcNow().UtcDateTime
        };

        var result = await _userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            throw new Domain.Common.DomainException(
                string.Join(" ", result.Errors.Select(e => Translate(e.Code))));
        }

        var roleResult = await _userManager.AddToRoleAsync(user, AppRoles.Requester);
        if (!roleResult.Succeeded)
        {
            throw new Domain.Common.DomainException(
                string.Join(" ", roleResult.Errors.Select(e => Translate(e.Code))));
        }

        return await LoginAsync(new LoginRequest { UserName = userName, Password = request.Password }, cancellationToken);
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
                string.Join(" ", result.Errors.Select(e => Translate(e.Code, ChangePasswordFailureMessage))));
        }
    }

    private static string Translate(string code, string failureMessage = RegisterFailureMessage) => code switch
    {
        "PasswordMismatch" => "رمز عبور فعلی نادرست است.",
        "PasswordTooShort" => "رمز عبور باید حداقل ۸ کاراکتر باشد.",
        "PasswordRequiresDigit" => "رمز عبور باید شامل رقم باشد.",
        "PasswordRequiresLower" => "رمز عبور باید شامل حرف کوچک باشد.",
        "PasswordRequiresUpper" => "رمز عبور باید شامل حرف بزرگ باشد.",
        "DuplicateUserName" => "این نام کاربری قبلاً ثبت شده است.",
        "DuplicateEmail" => "این نشانی ایمیل قبلاً ثبت شده است.",
        "InvalidUserName" => "نام کاربری فقط می‌تواند شامل حروف، اعداد و نویسه‌های . _ - @ باشد.",
        "InvalidEmail" => "نشانی ایمیل معتبر نیست.",
        _ => failureMessage
    };
}
