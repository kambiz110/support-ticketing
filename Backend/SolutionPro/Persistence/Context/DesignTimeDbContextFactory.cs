using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SolutionPro.Persistence.Context;

/// <summary>
/// Used only by the EF Core tooling (migrations). Migrations are generated for SQL Server, which is
/// the production provider; the development runtime uses SQLite with a schema created from the model.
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
