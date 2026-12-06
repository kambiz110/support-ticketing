namespace SolutionPro.Application.Common.Interfaces;

/// <summary>
/// The authenticated caller. Authorization decisions use this, never client supplied ids.
/// </summary>
public interface ICurrentUserService
{
    Guid? UserId { get; }
    string? UserName { get; }
    IReadOnlyCollection<string> Roles { get; }
    bool IsAuthenticated { get; }
    bool IsInRole(string role);
}
