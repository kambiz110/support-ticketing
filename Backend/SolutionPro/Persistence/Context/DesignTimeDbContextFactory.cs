using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SolutionPro.Persistence.Context;

/// <summary>
/// Used only by the EF Core tooling (migrations). The project targets SQL Server only, so every
/// migration is generated against the SQL Server provider.
/// </summary>
public class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer("Server=(localdb)\\mssqllocaldb;Database=ItManagement;Trusted_Connection=True;TrustServerCertificate=True")
            .Options;

        return new AppDbContext(options, TimeProvider.System);
    }
}
