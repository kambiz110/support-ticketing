using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Domain.Common;

namespace SolutionPro.EndPointApi.Middleware;

/// <summary>
/// Translates application/domain exceptions into RFC 7807 ProblemDetails responses. Unhandled
/// exceptions are logged and reported without leaking internal details to the client.
/// </summary>
public class ExceptionHandlingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception exception)
        {
            await HandleAsync(context, exception);
        }
    }

    private async Task HandleAsync(HttpContext context, Exception exception)
    {
        if (context.Response.HasStarted)
        {
            throw exception;
        }

        var (status, title, detail) = exception switch
        {
            DomainException domain => (StatusCodes.Status400BadRequest, "قاعده کسب‌وکار نقض شد", domain.Message),
            NotFoundException notFound => (StatusCodes.Status404NotFound, "یافت نشد", notFound.Message),
            ForbiddenAccessException forbidden => (StatusCodes.Status403Forbidden, "دسترسی مجاز نیست", forbidden.Message),
            UnauthorizedAccessException unauthorized =>
                (StatusCodes.Status401Unauthorized, "احراز هویت ناموفق", unauthorized.Message),
            _ => (StatusCodes.Status500InternalServerError, "خطای سرور",
                "خطای غیرمنتظره‌ای رخ داد. لطفاً بعداً تلاش کنید.")
        };

        if (status == StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(exception, "Unhandled exception on {Method} {Path}", context.Request.Method, context.Request.Path);
        }
        else
        {
            _logger.LogWarning("Handled {Status} on {Method} {Path}: {Message}", status, context.Request.Method,
                context.Request.Path, exception.Message);
        }

        context.Response.Clear();
        context.Response.StatusCode = status;
        context.Response.ContentType = "application/problem+json";

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path
        };
        problem.Extensions["traceId"] = context.TraceIdentifier;

        await context.Response.WriteAsJsonAsync(problem);
    }
}
