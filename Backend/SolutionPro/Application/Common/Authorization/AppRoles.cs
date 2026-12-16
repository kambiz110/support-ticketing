namespace SolutionPro.Application.Common.Authorization;

/// <summary>
/// Role names are a single source of truth shared by the API policies and the seed data.
/// </summary>
public static class AppRoles
{
    public const string SystemAdministrator = "SystemAdministrator";
    public const string ITManager = "ITManager";
    public const string ITSupervisor = "ITSupervisor";
    public const string ITExpert = "ITExpert";
    public const string Requester = "Requester";
    public const string Auditor = "Auditor";

    public static readonly string[] All =
    {
        SystemAdministrator, ITManager, ITSupervisor, ITExpert, Requester, Auditor
    };

    /// <summary>Roles allowed to review and route incoming requests.</summary>
    public static readonly string[] RequestReviewers = { SystemAdministrator, ITManager };

    /// <summary>Roles allowed to create tasks and approve work logs.</summary>
    public static readonly string[] WorkManagers = { SystemAdministrator, ITManager, ITSupervisor };

    public const string StaffRoles = SystemAdministrator + "," + ITManager + "," + ITSupervisor + "," + ITExpert + "," + Auditor;
    public const string ManagerRoles = SystemAdministrator + "," + ITManager;
    public const string SupervisorRoles = SystemAdministrator + "," + ITManager + "," + ITSupervisor;
    /// <summary>Roles allowed to open management reports; row scope is enforced in the service.</summary>
    public const string ReportRoles = SystemAdministrator + "," + ITManager + "," + ITSupervisor + "," + ITExpert;

    /// <summary>Roles that own IT work and may open the current-actions workspace.</summary>
    public const string CurrentActionRoles = SystemAdministrator + "," + ITManager + "," + ITSupervisor + "," + ITExpert;
}
