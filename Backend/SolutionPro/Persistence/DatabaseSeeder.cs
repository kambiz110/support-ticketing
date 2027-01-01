using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Organization;
using SolutionPro.Domain.Requests;
using SolutionPro.Domain.Services;
using SolutionPro.Domain.Tasks;
using SolutionPro.Domain.WorkLogs;
using SolutionPro.Persistence.Context;
using SolutionPro.Persistence.Identity;

namespace SolutionPro.Persistence;

/// <summary>
/// Creates the roles, the administrator account, master data and (optionally) demo records.
/// Every step is idempotent so it is safe to run on each startup.
/// </summary>
public static class DatabaseSeeder
{
    // Role removed from the authorization model; kept only so existing databases can be migrated.
    private const string RetiredDepartmentManagerRole = "DepartmentManager";

    public static async Task SeedAsync(
        IServiceProvider services,
        string adminPassword,
        bool seedDemoData,
        CancellationToken cancellationToken = default)
    {
        using var scope = services.CreateScope();
        var provider = scope.ServiceProvider;

        var db = provider.GetRequiredService<AppDbContext>();
        var roleManager = provider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        var userManager = provider.GetRequiredService<UserManager<ApplicationUser>>();
        var logger = provider.GetRequiredService<ILoggerFactory>().CreateLogger(nameof(DatabaseSeeder));
        var timeProvider = provider.GetRequiredService<TimeProvider>();

        await SeedRolesAsync(roleManager, logger);
        await RetireObsoleteRolesAsync(roleManager, userManager, logger);

        var units = await SeedOrganizationalUnitsAsync(db, cancellationToken);
        await SeedPositionsAsync(db, units, cancellationToken);
        var skills = await SeedSkillsAsync(db, cancellationToken);
        var categories = await SeedCatalogAsync(db, cancellationToken);
        var teams = await SeedTeamsAsync(db, skills, cancellationToken);

        var users = await SeedUsersAsync(userManager, logger, adminPassword, units, cancellationToken);
        await SeedTeamMembershipsAsync(db, teams, users, timeProvider, cancellationToken);
        await SeedUserSkillsAsync(db, users, skills, cancellationToken);

        if (seedDemoData)
        {
            await SeedDemoWorkflowAsync(db, timeProvider, units, categories, teams, users, cancellationToken);
        }
    }

    private static async Task SeedPositionsAsync(
        AppDbContext db,
        IReadOnlyDictionary<string, OrganizationalUnit> units,
        CancellationToken cancellationToken)
    {
        var existing = await db.Positions.ToDictionaryAsync(p => p.Title, cancellationToken);
        if (existing.Count > 0) return;

        var positions = new Position[]
        {
            new Position { Title = "کارشناس شبکه و زیرساخت", OrganizationalUnitId = units["IT"].Id, IsActive = true },
            new Position { Title = "کارشناس سخت‌افزار و تعمیرات", OrganizationalUnitId = units["IT"].Id, IsActive = true },
            new Position { Title = "کارشناس نرم‌افزار", OrganizationalUnitId = units["IT"].Id, IsActive = true },
            new Position { Title = "سرپرست گروه", OrganizationalUnitId = units["IT"].Id, IsActive = true },
            new Position { Title = "مدیر سامانه", OrganizationalUnitId = units["IT"].Id, IsActive = true },
            new Position { Title = "کارشناس منابع انسانی", OrganizationalUnitId = units["ADMIN"].Id, IsActive = true },
            new Position { Title = "مدیر مالی", OrganizationalUnitId = units["ADMIN"].Id, IsActive = true }
        };

        db.Positions.AddRange(positions);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static async Task SeedUserSkillsAsync(
        AppDbContext db,
        IReadOnlyDictionary<string, ApplicationUser> users,
        IReadOnlyDictionary<string, Skill> skills,
        CancellationToken cancellationToken)
    {
        if (await db.UserSkills.AnyAsync(cancellationToken)) return;

        var assignments = new (string UserName, string SkillName, int Level)[]
        {
            ("expert.network", "شبکه و زیرساخت", 4),
            ("it.supervisor", "شبکه و زیرساخت", 4),
            ("expert.hardware", "سخت‌افزار و تعمیرات", 4),
            ("it.supervisor", "سخت‌افزار و تعمیرات", 3),
            ("expert.dev", "توسعه نرم‌افزار", 4),
            ("it.manager", "توسعه نرم‌افزار", 2),
            ("it.supervisor", "امنیت اطلاعات", 3),
            ("admin", "امنیت اطلاعات", 2),
            ("auditor", "امنیت اطلاعات", 2)
        };

        foreach (var (userName, skillName, level) in assignments)
        {
            if (!users.TryGetValue(userName, out var user) ||
                !skills.TryGetValue(skillName, out var skill)) continue;

            db.UserSkills.Add(new UserSkill
            {
                UserId = user.Id,
                SkillId = skill.Id,
                Level = level
            });
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static async Task SeedRolesAsync(RoleManager<IdentityRole<Guid>> roleManager, ILogger logger)
    {
        foreach (var role in AppRoles.All)
        {
            if (!await roleManager.RoleExistsAsync(role))
            {
                var result = await roleManager.CreateAsync(new IdentityRole<Guid>(role));
                if (!result.Succeeded)
                {
                    logger.LogError("Failed to create role {Role}: {Errors}", role,
                        string.Join("; ", result.Errors.Select(e => e.Description)));
                }
            }
        }
    }

    private static async Task RetireObsoleteRolesAsync(
        RoleManager<IdentityRole<Guid>> roleManager,
        UserManager<ApplicationUser> userManager,
        ILogger logger)
    {
        if (!await roleManager.RoleExistsAsync(RetiredDepartmentManagerRole))
        {
            return;
        }

        // The retired role never granted capabilities beyond Requester, so existing members are
        // moved to Requester before the role row is removed.
        foreach (var user in await userManager.GetUsersInRoleAsync(RetiredDepartmentManagerRole))
        {
            var removeResult = await userManager.RemoveFromRoleAsync(user, RetiredDepartmentManagerRole);
            if (!removeResult.Succeeded)
            {
                logger.LogError("Failed to remove user {UserName} from retired role {Role}: {Errors}",
                    user.UserName, RetiredDepartmentManagerRole,
                    string.Join("; ", removeResult.Errors.Select(e => e.Description)));
                continue;
            }

            if (!await userManager.IsInRoleAsync(user, AppRoles.Requester))
            {
                var addResult = await userManager.AddToRoleAsync(user, AppRoles.Requester);
                if (!addResult.Succeeded)
                {
                    logger.LogError("Failed to move user {UserName} to role {Role}: {Errors}",
                        user.UserName, AppRoles.Requester,
                        string.Join("; ", addResult.Errors.Select(e => e.Description)));
                }
            }
        }

        var role = await roleManager.FindByNameAsync(RetiredDepartmentManagerRole);
        if (role is null)
        {
            return;
        }

        var result = await roleManager.DeleteAsync(role);
        if (result.Succeeded)
        {
            logger.LogInformation("Retired role {Role} removed and its members moved to {RequesterRole}.",
                RetiredDepartmentManagerRole, AppRoles.Requester);
        }
        else
        {
            logger.LogError("Failed to remove retired role {Role}: {Errors}", RetiredDepartmentManagerRole,
                string.Join("; ", result.Errors.Select(e => e.Description)));
        }
    }

    private static async Task<Dictionary<string, OrganizationalUnit>> SeedOrganizationalUnitsAsync(
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        var existing = await db.OrganizationalUnits.ToDictionaryAsync(u => u.Code, cancellationToken);
        if (existing.Count > 0)
        {
            return existing;
        }

        var it = new OrganizationalUnit { Name = "اداره فناوری اطلاعات و ارتباطات", Code = "IT" };
        var admin = new OrganizationalUnit { Name = " اداری و مالی", Code = "ADMIN" };
        var accounting = new OrganizationalUnit { Name = "معاونت تربیت و آموزش", Code = "ACC", Parent = admin };
        var health = new OrganizationalUnit { Name = "معاونت نظارت و ارزشیابی مکتبی", Code = "HEALTH" };

        db.OrganizationalUnits.AddRange(it, admin, accounting, health);
        await db.SaveChangesAsync(cancellationToken);

        return new Dictionary<string, OrganizationalUnit>
        {
            [it.Code] = it,
            [admin.Code] = admin,
            [accounting.Code] = accounting,
            [health.Code] = health
        };
    }

    private static async Task<Dictionary<string, Skill>> SeedSkillsAsync(AppDbContext db, CancellationToken cancellationToken)
    {
        var existing = await db.Skills.ToDictionaryAsync(s => s.Name, cancellationToken);
        if (existing.Count > 0)
        {
            return existing;
        }

        var skills = new[]
        {
            new Skill { Name = "شبکه و زیرساخت" },
            new Skill { Name = "سخت‌افزار و تعمیرات" },
            new Skill { Name = "توسعه نرم‌افزار" },
            new Skill { Name = "امنیت اطلاعات" }
        };

        db.Skills.AddRange(skills);
        await db.SaveChangesAsync(cancellationToken);

        return skills.ToDictionary(s => s.Name);
    }

    private static async Task<Dictionary<string, ServiceCategory>> SeedCatalogAsync(
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        var existing = await db.ServiceCategories
            .Include(c => c.Types)
            .ToDictionaryAsync(c => c.Code, cancellationToken);

        if (existing.Count > 0)
        {
            return existing;
        }

        var hardware = new ServiceCategory
        {
            Name = "سخت‌افزار",
            Code = "HW",
            Description = "تعمیر و نگهداری رایانه، پرینتر و قطعات",
            SortOrder = 1
        };
        hardware.Types.Add(new ServiceType { Name = "تعمیر رایانه", Code = "HW-PC", Description = "رفع خرابی رایانه و لپ‌تاپ" });
        hardware.Types.Add(new ServiceType { Name = "تعمیر پرینتر", Code = "HW-PRN", Description = "رفع خرابی پرینتر و اسکنر" });

        var network = new ServiceCategory
        {
            Name = "شبکه و زیرساخت",
            Code = "NET",
            Description = "نود شبکه، کابل‌کشی، سوئیچ و سرور",
            SortOrder = 2
        };
        network.Types.Add(new ServiceType { Name = "قطعی نود شبکه", Code = "NET-NODE", Description = "رفع قطعی شبکه" });
        network.Types.Add(new ServiceType { Name = "کابل‌کشی و پسیو", Code = "NET-CAB", Description = "کابل‌کشی و تجهیزات پسیو" });

        var softwareSupport = new ServiceCategory
        {
            Name = "پشتیبانی نرم‌افزار",
            Code = "SWS",
            Description = "نصب، به‌روزرسانی و رفع اشکال نرم‌افزار",
            SortOrder = 3
        };
        softwareSupport.Types.Add(new ServiceType { Name = "نصب نرم‌افزار", Code = "SWS-INS" });
        softwareSupport.Types.Add(new ServiceType { Name = "رفع اشکال نرم‌افزاری", Code = "SWS-FIX" });

        var development = new ServiceCategory
        {
            Name = "توسعه نرم‌افزار",
            Code = "DEV",
            Description = "توسعه سامانه، قابلیت جدید و اصلاح خطا",
            SortOrder = 4
        };
        development.Types.Add(new ServiceType { Name = "قابلیت جدید", Code = "DEV-FEAT" });
        development.Types.Add(new ServiceType { Name = "اصلاح خطا", Code = "DEV-BUG" });

        var security = new ServiceCategory
        {
            Name = "دسترسی و امنیت",
            Code = "SEC",
            Description = "ایجاد حساب، مجوز و دسترسی",
            SortOrder = 5
        };
        security.Types.Add(new ServiceType { Name = "ایجاد دسترسی", Code = "SEC-ACC" });
        security.Types.Add(new ServiceType { Name = "بازنشانی رمز", Code = "SEC-PWD" });

        db.ServiceCategories.AddRange(hardware, network, softwareSupport, development, security);
        await db.SaveChangesAsync(cancellationToken);

        return new Dictionary<string, ServiceCategory>
        {
            [hardware.Code] = hardware,
            [network.Code] = network,
            [softwareSupport.Code] = softwareSupport,
            [development.Code] = development,
            [security.Code] = security
        };
    }

    private static async Task<Dictionary<string, Team>> SeedTeamsAsync(
        AppDbContext db,
        IReadOnlyDictionary<string, Skill> skills,
        CancellationToken cancellationToken)
    {
        var existing = await db.Teams.ToDictionaryAsync(t => t.Code, cancellationToken);
        if (existing.Count > 0)
        {
            return existing;
        }

        var networkCategoryId = db.ServiceCategories
            .Where(c => c.Code == "NET").Select(c => c.Id).FirstOrDefault();

        var networkTeam = new Team
        {
            Name = "گروه شبکه و زیرساخت",
            Code = "T-NET",
            Description = "پشتیبانی شبکه، سرور و زیرساخت",
            ServiceCategoryId = networkCategoryId == Guid.Empty ? null : networkCategoryId
        };
        networkTeam.Skills.Add(new TeamSkill { SkillId = skills["شبکه و زیرساخت"].Id });
        networkTeam.Skills.Add(new TeamSkill { SkillId = skills["امنیت اطلاعات"].Id });

        var hardwareTeam = new Team
        {
            Name = "گروه سخت‌افزار و پشتیبانی",
            Code = "T-HW",
            Description = "تعمیر و نگهداری تجهیزات رایانه‌ای"
        };
        hardwareTeam.Skills.Add(new TeamSkill { SkillId = skills["سخت‌افزار و تعمیرات"].Id });

        var devTeam = new Team
        {
            Name = "گروه توسعه نرم‌افزار",
            Code = "T-DEV",
            Description = "توسعه و پشتیبانی سامانه‌های نرم‌افزاری"
        };
        devTeam.Skills.Add(new TeamSkill { SkillId = skills["توسعه نرم‌افزار"].Id });

        db.Teams.AddRange(networkTeam, hardwareTeam, devTeam);
        await db.SaveChangesAsync(cancellationToken);

        return new Dictionary<string, Team>
        {
            [networkTeam.Code] = networkTeam,
            [hardwareTeam.Code] = hardwareTeam,
            [devTeam.Code] = devTeam
        };
    }

    private static async Task<Dictionary<string, ApplicationUser>> SeedUsersAsync(
        UserManager<ApplicationUser> userManager,
        ILogger logger,
        string adminPassword,
        IReadOnlyDictionary<string, OrganizationalUnit> units,
        CancellationToken cancellationToken)
    {
        var definitions = new (string UserName, string FullName, string Role, string UnitCode)[]
        {
            ("admin", "مدیر سامانه", AppRoles.SystemAdministrator, "IT"),
            ("it.manager", "رئیس اداره فناوری اطلاعات", AppRoles.ITManager, "IT"),
            ("it.supervisor", "سرپرست گروه شبکه", AppRoles.ITSupervisor, "IT"),
            ("expert.network", "کارشناس شبکه", AppRoles.ITExpert, "IT"),
            ("expert.hardware", "کارشناس سخت‌افزار", AppRoles.ITExpert, "IT"),
            ("expert.dev", "کارشناس نرم‌افزار", AppRoles.ITExpert, "IT"),
            ("requester.hr", "کارشناس منابع انسانی", AppRoles.Requester, "ADMIN"),
            ("manager.finance", "مدیر مالی", AppRoles.Requester, "ADMIN"),
            ("auditor", "بازرس سامانه", AppRoles.Auditor, "IT")
        };

        var users = new Dictionary<string, ApplicationUser>();

        foreach (var definition in definitions)
        {
            var user = await userManager.FindByNameAsync(definition.UserName);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    UserName = definition.UserName,
                    Email = $"{definition.UserName}@it.local",
                    FullName = definition.FullName,
                    OrganizationalUnitId = units.TryGetValue(definition.UnitCode, out var unit) ? unit.Id : null,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };

                var result = await userManager.CreateAsync(user, adminPassword);
                if (!result.Succeeded)
                {
                    logger.LogError("Failed to create seed user {UserName}: {Errors}", definition.UserName,
                        string.Join("; ", result.Errors.Select(e => e.Description)));
                    continue;
                }
            }

            if (!await userManager.IsInRoleAsync(user, definition.Role))
            {
                await userManager.AddToRoleAsync(user, definition.Role);
            }

            users[definition.UserName] = user;
        }

        return users;
    }

    private static async Task SeedTeamMembershipsAsync(
        AppDbContext db,
        IReadOnlyDictionary<string, Team> teams,
        IReadOnlyDictionary<string, ApplicationUser> users,
        TimeProvider timeProvider,
        CancellationToken cancellationToken)
    {
        var memberships = new (string TeamCode, string UserName, bool IsLeader)[]
        {
            ("T-NET", "it.supervisor", true),
            ("T-NET", "expert.network", false),
            ("T-HW", "expert.hardware", true),
            ("T-DEV", "expert.dev", true)
        };

        var changed = false;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var membership in memberships)
        {
            if (!teams.TryGetValue(membership.TeamCode, out var team) ||
                !users.TryGetValue(membership.UserName, out var user))
            {
                continue;
            }

            var exists = await db.TeamMembers
                .AnyAsync(m => m.TeamId == team.Id && m.UserId == user.Id, cancellationToken);

            if (exists)
            {
                continue;
            }

            db.TeamMembers.Add(new TeamMember
            {
                TeamId = team.Id,
                UserId = user.Id,
                IsLeader = membership.IsLeader,
                JoinedAt = now,
                IsActive = true
            });
            changed = true;
        }

        if (changed)
        {
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    private static async Task SeedDemoWorkflowAsync(
        AppDbContext db,
        TimeProvider timeProvider,
        IReadOnlyDictionary<string, OrganizationalUnit> units,
        IReadOnlyDictionary<string, ServiceCategory> categories,
        IReadOnlyDictionary<string, Team> teams,
        IReadOnlyDictionary<string, ApplicationUser> users,
        CancellationToken cancellationToken)
    {
        if (await db.ServiceRequests.AnyAsync(cancellationToken))
        {
            return;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        var hardwareType = categories["HW"].Types.First(t => t.Code == "HW-PRN");
        var networkType = categories["NET"].Types.First(t => t.Code == "NET-NODE");

        var request = ServiceRequest.Create(
            $"SR-{now.Year}-00001",
            "خرابی پرینتر واحد حسابداری",
            "پرینتر لیزری واحد حسابداری کاغذ را گیر می‌اندازد و چاپ ناقص انجام می‌شود.",
            users["requester.hr"].Id,
            units["ACC"].Id,
            categories["HW"].Id,
            hardwareType.Id,
            Priority.High,
            now.AddDays(3),
            now.AddDays(-2));

        db.ServiceRequests.Add(request);
        await db.SaveChangesAsync(cancellationToken);

        request.TransitionTo(ServiceRequestStatus.UnderReview, users["it.manager"].Id, now, "بررسی درخواست");
        request.Assign(users["it.manager"].Id, null, teams["T-HW"].Id, now.AddDays(2), 4m, "ارجاع به گروه سخت‌افزار", false, now);
        request.TransitionTo(ServiceRequestStatus.Approved, users["it.manager"].Id, now, "تأیید درخواست");
        request.TransitionTo(ServiceRequestStatus.Assigned, users["it.manager"].Id, now);

        var secondRequest = ServiceRequest.Create(
            $"SR-{now.Year}-00002",
            "قطعی شبکه در طبقه دوم",
            "از صبح امروز ارتباط شبکه در طبقه دوم معاونت بهداشتی قطع است.",
            users["requester.hr"].Id,
            units["HEALTH"].Id,
            categories["NET"].Id,
            networkType.Id,
            Priority.Critical,
            now.AddDays(1),
            now.AddDays(-1));

        db.ServiceRequests.Add(secondRequest);
        await db.SaveChangesAsync(cancellationToken);

        await db.SaveChangesAsync(cancellationToken);

        var task = WorkTask.Create(
            $"TK-{now.Year}-00001",
            "رفع خرابی پرینتر حسابداری",
            "بررسی و تعمیر پرینتر لیزری واحد حسابداری",
            users["it.manager"].Id,
            teams["T-HW"].Id,
            request.Id,
            now.AddDays(-1),
            now.AddDays(2),
            6m,
            Priority.High);

        task.AssignUser(users["expert.hardware"].Id, users["it.manager"].Id, ResponsibilityType.Owner, now);
        db.WorkTasks.Add(task);
        await db.SaveChangesAsync(cancellationToken);

        var log = WorkLog.Create(
            task.Id,
            users["expert.hardware"].Id,
            now.AddDays(-1),
            2.5m,
            "بازدید اولیه و تشخیص گیر کردن کاغذ در مسیر تغذیه",
            30,
            now);
        db.WorkLogs.Add(log);

        var pendingLog = WorkLog.Create(
            task.Id,
            users["expert.hardware"].Id,
            now,
            1.5m,
            "تعویض غلتک تغذیه کاغذ",
            null,
            now);
        db.WorkLogs.Add(pendingLog);

        await db.SaveChangesAsync(cancellationToken);
    }
}
