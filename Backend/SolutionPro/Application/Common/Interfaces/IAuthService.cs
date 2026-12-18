namespace SolutionPro.Application.Common.Interfaces;

public sealed record LoginRequest
{
    public string UserName { get; init; } = string.Empty;
    public string Password { get; init; } = string.Empty;
    public string? CaptchaId { get; init; }
    public string? CaptchaCode { get; init; }
}

public sealed record LoginResponse
{
    public string AccessToken { get; init; } = string.Empty;
    public DateTime ExpiresAtUtc { get; init; }
    public Guid UserId { get; init; }
    public string FullName { get; init; } = string.Empty;
    public string UserName { get; init; } = string.Empty;
    public IReadOnlyList<string> Roles { get; init; } = Array.Empty<string>();
}

public sealed record RegisterRequest
{
    public string UserName { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string PersonnelNumber { get; init; } = string.Empty;
    public string Rank { get; init; } = string.Empty;
    public Guid OrganizationalUnitId { get; init; }
    public string Password { get; init; } = string.Empty;
    public string? CaptchaId { get; init; }
    public string? CaptchaCode { get; init; }
}

public sealed record ChangePasswordRequest
{
    public string CurrentPassword { get; init; } = string.Empty;
    public string NewPassword { get; init; } = string.Empty;
}

public interface IAuthService
{
    Task<LoginResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken);

    /// <summary>
    /// Creates a self-service account. New accounts always get the Requester role; every other role is
    /// granted by an administrator so a public endpoint can never hand out elevated access.
    /// </summary>
    Task<LoginResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken);

    Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken cancellationToken);
}
