namespace SolutionPro.Domain.Common;

/// <summary>
/// Thrown when a business rule (invariant or state transition) would be violated.
/// The API layer translates it into a 400 ProblemDetails response.
/// </summary>
public sealed class DomainException : Exception
{
    public DomainException(string message) : base(message)
    {
    }
}
