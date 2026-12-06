using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Persistence.Context;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Persistence;

public static class DependencyInjection
{
    public const string SqlServerProvider = "SqlServer";
    public const string SqliteProvider = "Sqlite";

    /// <summary>
    /// Registers the DbContext, the Identity stores and the persistence contract.
    /// The provider is chosen by configuration so the same model serves SQL Server (production)
    /// and SQLite (local development and acceptance tests).
    /// </summary>
    public static IServiceCollection AddPersistence(
        this IServiceCollection services,
        string provider,
        string connectionString)
    {
        services.AddDbContext<AppDbContext>(options =>
        {
            if (provider.Equals(SqliteProvider, StringComparison.OrdinalIgnoreCase))
            {
                options.UseSqlite(connectionString);
            }
            else
            {
                options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(3));
            }
        });

        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.User.RequireUniqueEmail = false;
                options.Password.RequiredLength = 8;
                options.Password.RequireNonAlphanumeric = false;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<AppDbContext>();

        return services;
    }

    public static bool IsSqlite(string provider) =>
        provider.Equals(SqliteProvider, StringComparison.OrdinalIgnoreCase);
}
