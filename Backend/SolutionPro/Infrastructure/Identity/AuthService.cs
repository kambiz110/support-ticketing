using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Identity;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Infrastructure.Identity;

public class AuthService : IAuthService
{
    private const string RegisterFailureMessage = "ثبت‌نام انجام نشد. دوباره تلاش کنید.";
    private const string ChangePasswordFailureMessage = "تغییر رمز عبور انجام نشد. دوباره تلاش کنید.";

    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ITokenService _tokenService;
    private readonly IApplicationDbContext _db;
    private readonly TimeProvider _timeProvider;
    private readonly ICaptchaService _captcha;

    public AuthService(
        UserManager<ApplicationUser> userManager,
        ITokenService tokenService,
        IApplicationDbContext db,
        TimeProvider timeProvider,
        ICaptchaService captcha)
    {
        _userManager = userManager;
        _tokenService = tokenService;
        _db = db;
        _timeProvider = timeProvider;
        _captcha = captcha;
    }

    public async Task<LoginResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrWhiteSpace(request.Password))
        {
            throw new Domain.Common.DomainException("نام کاربری و رمز عبور الزامی است.");
        }

        var captchaResult = _captcha.Validate(request.CaptchaId, request.CaptchaCode);
        if (!captchaResult.IsValid)
        {
            throw new Domain.Common.DomainException(captchaResult.ErrorMessage ?? "کد CAPTCHA نامعتبر است.");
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

        var captchaResult = _captcha.Validate(request.CaptchaId, request.CaptchaCode);
        if (!captchaResult.IsValid)
        {
            throw new Domain.Common.DomainException(captchaResult.ErrorMessage ?? "کد CAPTCHA نامعتبر است.");
        }

        var personnelNumber = PersonnelNumberRules.Normalize(request.PersonnelNumber);
        if (personnelNumber is null)
        {
            throw new Domain.Common.DomainException("شمار پرسنلی الزامی است.");
        }

        if (!PersonnelNumberRules.IsValid(personnelNumber))
        {
            throw new Domain.Common.DomainException(
                "شمار پرسنلی باید ۳ تا ۲۰ کاراکتر و شامل حروف انگلیسی، رقم، نقطه، خط تیره یا زیرخط باشد و با حرف یا رقم شروع شود.");
        }

        if (string.IsNullOrWhiteSpace(request.Rank))
        {
            throw new Domain.Common.DomainException("رتبه الزامی است.");
        }

        if (request.OrganizationalUnitId == Guid.Empty)
        {
            throw new Domain.Common.DomainException("انتخاب واحد سازمانی الزامی است.");
        }

        var unitExists = await _db.OrganizationalUnits
            .AnyAsync(u => u.Id == request.OrganizationalUnitId && u.IsActive, cancellationToken);
        if (!unitExists)
        {
            throw new Domain.Common.DomainException("واحد سازمانی انتخاب‌شده معتبر یا فعال نیست.");
        }

        var userName = request.UserName.Trim();

        if (await _userManager.FindByNameAsync(userName) is not null)
        {
            throw new Domain.Common.DomainException("این نام کاربری قبلاً ثبت شده است.");
        }

        if (await _userManager.Users.AnyAsync(u => u.PersonnelNumber == personnelNumber, cancellationToken))
        {
            throw new Domain.Common.DomainException("این شمار پرسنلی قبلاً ثبت شده است.");
        }

        var user = new ApplicationUser
        {
            UserName = userName,
            Email = PersonnelNumberRules.BuildEmail(personnelNumber),
            PersonnelNumber = personnelNumber,
            Rank = request.Rank.Trim(),
            FullName = request.FullName.Trim(),
            OrganizationalUnitId = request.OrganizationalUnitId,
            IsActive = true,
            CreatedAt = _timeProvider.GetUtcNow().UtcDateTime
        };

        IdentityResult result;
        try
        {
            result = await _userManager.CreateAsync(user, request.Password);
        }
        catch (DbUpdateException)
        {
            throw new Domain.Common.DomainException("این شمار پرسنلی یا نام کاربری قبلاً ثبت شده است.");
        }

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
