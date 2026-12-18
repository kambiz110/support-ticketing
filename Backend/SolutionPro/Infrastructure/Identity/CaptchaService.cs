using System.Security.Cryptography;
using SolutionPro.Application.Common.Interfaces;

namespace SolutionPro.Infrastructure.Identity;

/// <summary>
/// In-memory CAPTCHA service. Generates an SVG image with a simple arithmetic expression
/// (two-digit number + one-digit number) and keeps the expected answer for a few minutes.
/// </summary>
public class CaptchaService : ICaptchaService
{
    private const int ChallengeTtlSeconds = 300; // 5 minutes
    private const int TwoDigitMin = 10;
    private const int TwoDigitMax = 99;
    private const int OneDigitMin = 1;
    private const int OneDigitMax = 9;

    // In production with multiple API instances this should be replaced with a distributed cache (Redis).
    private readonly Dictionary<string, CaptchaEntry> _challenges = new();

    public CaptchaChallenge GenerateChallenge()
    {
        var twoDigit = RandomInt(TwoDigitMin, TwoDigitMax);
        var oneDigit = RandomInt(OneDigitMin, OneDigitMax);
        var answer = twoDigit + oneDigit;
        var captchaId = Guid.NewGuid().ToString("N");

        _challenges[captchaId] = new CaptchaEntry
        {
            Answer = answer,
            ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(ChallengeTtlSeconds)
        };

        PurgeExpired();

        return new CaptchaChallenge
        {
            CaptchaId = captchaId,
            ImageDataUrl = $"data:image/svg+xml;base64,{Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(BuildSvg(twoDigit, oneDigit)))}",
            Expression = $"{twoDigit} + {oneDigit}",
            ExpiresInSeconds = ChallengeTtlSeconds
        };
    }

    public CaptchaValidationResult Validate(string? captchaId, string? userAnswer)
    {
        if (string.IsNullOrWhiteSpace(captchaId) || !_challenges.TryGetValue(captchaId, out var entry))
        {
            return new CaptchaValidationResult { IsValid = false, ErrorMessage = "کد CAPTCHA منقضی شده است. دوباره تلاش کنید." };
        }

        if (entry.ExpiresAt < DateTimeOffset.UtcNow)
        {
            _challenges.Remove(captchaId);
            return new CaptchaValidationResult { IsValid = false, ErrorMessage = "کد CAPTCHA منقضی شده است. دوباره تلاش کنید." };
        }

        var valid = int.TryParse(userAnswer, out var parsed) && parsed == entry.Answer;
        // Consume the challenge so it cannot be reused.
        _challenges.Remove(captchaId);

        return valid
            ? new CaptchaValidationResult { IsValid = true }
            : new CaptchaValidationResult { IsValid = false, ErrorMessage = "کد CAPTCHA نادرست است." };
    }

    private static int RandomInt(int min, int max)
    {
        var bytes = new byte[4];
        RandomNumberGenerator.Fill(bytes);
        var value = BitConverter.ToUInt32(bytes, 0);
        return min + (int)(value % (uint)(max - min + 1));
    }

    private void PurgeExpired()
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var key in _challenges.Keys.Where(k => _challenges[k].ExpiresAt < now).ToList())
        {
            _challenges.Remove(key);
        }
    }

    private static string BuildSvg(int twoDigit, int oneDigit)
    {
        var expr = $"{twoDigit} + {oneDigit} = ?";
        return $$"""
        <svg xmlns="http://www.w3.org/2000/svg" width="220" height="70" viewBox="0 0 220 70">
          <rect width="220" height="70" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
          <text x="110" y="42" font-family="Courier New, monospace" font-size="26" font-weight="bold"
                fill="#0f172a" text-anchor="middle" dominant-baseline="middle">{{expr}}</text>
          <line x1="40" y1="52" x2="180" y2="52" stroke="#94a3b8" stroke-width="1.2"/>
        </svg>
        """;
    }

    private sealed record CaptchaEntry
    {
        public int Answer { get; init; }
        public DateTimeOffset ExpiresAt { get; init; }
    }
}
