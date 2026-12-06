namespace SolutionPro.Application.Common.Interfaces;

public sealed record AccessTokenResult(string Value, DateTime ExpiresAtUtc);

public interface ITokenService
{
    AccessTokenResult CreateToken(Guid userId, string userName, string fullName, IEnumerable<string> roles);
}
