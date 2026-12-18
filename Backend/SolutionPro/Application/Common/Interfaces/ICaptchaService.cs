namespace SolutionPro.Application.Common.Interfaces;

/// <summary>
/// CAPTCHA challenge used on public endpoints (login / register) to prevent automated submissions.
/// The challenge is a simple arithmetic expression: a two-digit number plus a one-digit number.
/// </summary>
public sealed record CaptchaChallenge
{
    public string CaptchaId { get; init; } = string.Empty;
    public string ImageDataUrl { get; init; } = string.Empty;
    public string Expression { get; init; } = string.Empty;
    public int ExpiresInSeconds { get; init; }
}

/// <summary>
/// Result of validating a user-submitted CAPTCHA answer.
/// </summary>
public sealed record CaptchaValidationResult
{
    public bool IsValid { get; init; }
    public string? ErrorMessage { get; init; }
}

public interface ICaptchaService
{
    /// <summary>
    /// Generates a new CAPTCHA challenge image and stores the expected answer for a short time.
    /// </summary>
    CaptchaChallenge GenerateChallenge();

    /// <summary>
    /// Validates the user-submitted answer against the stored challenge. The challenge is consumed
    /// (removed) after validation so it cannot be reused.
    /// </summary>
    CaptchaValidationResult Validate(string? captchaId, string? userAnswer);
}
