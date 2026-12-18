using System.Text.RegularExpressions;

namespace SolutionPro.Application.Common.Identity;

/// <summary>
/// Single source of truth for the personnel number format and the email that is derived from it.
/// The personnel number is a public identifier, separate from the login user name.
/// </summary>
public static class PersonnelNumberRules
{
    public const string EmailDomain = "support.com";
    public const int MinLength = 3;
    public const int MaxLength = 20;

    private static readonly Regex Pattern =
        new("^[A-Za-z0-9][A-Za-z0-9._-]{2,19}$", RegexOptions.Compiled);

    public static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    public static bool IsValid(string value) => Pattern.IsMatch(value);

    public static string BuildEmail(string personnelNumber) => $"{personnelNumber}@{EmailDomain}";
}
