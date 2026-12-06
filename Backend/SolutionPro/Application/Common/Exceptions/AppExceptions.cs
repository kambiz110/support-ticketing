namespace SolutionPro.Application.Common.Exceptions;

/// <summary>Maps to HTTP 404.</summary>
public sealed class NotFoundException : Exception
{
    public NotFoundException(string message) : base(message)
    {
    }

    public NotFoundException(string entity, object key)
        : base($"{entity} با شناسه «{key}» یافت نشد.")
    {
    }
}

/// <summary>Maps to HTTP 403.</summary>
public sealed class ForbiddenAccessException : Exception
{
    public ForbiddenAccessException(string message = "شما مجوز انجام این عملیات را ندارید.") : base(message)
    {
    }
}
