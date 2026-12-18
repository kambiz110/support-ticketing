using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Interfaces;

namespace SolutionPro.EndPointApi.Controllers;

/// <summary>
/// Generates CAPTCHA challenge images for public auth endpoints (login / register).
/// </summary>
[ApiController]
[Route("api/v1/captcha")]
[AllowAnonymous]
public class CaptchaController : ControllerBase
{
    private readonly ICaptchaService _captcha;

    public CaptchaController(ICaptchaService captcha) => _captcha = captcha;

    /// <summary>
    /// Returns a new CAPTCHA challenge image (SVG as data URL) and a captchaId.
    /// The client must send captchaId and the solved answer back with login/register.
    /// </summary>
    [HttpGet]
    public ActionResult<CaptchaChallengeDto> GetChallenge()
    {
        var challenge = _captcha.GenerateChallenge();
        return Ok(new CaptchaChallengeDto
        {
            CaptchaId = challenge.CaptchaId,
            ImageDataUrl = challenge.ImageDataUrl,
            Expression = challenge.Expression,
            ExpiresInSeconds = challenge.ExpiresInSeconds
        });
    }
}

public sealed record CaptchaChallengeDto
{
    public string CaptchaId { get; init; } = string.Empty;
    public string ImageDataUrl { get; init; } = string.Empty;
    public string Expression { get; init; } = string.Empty;
    public int ExpiresInSeconds { get; init; }
}
