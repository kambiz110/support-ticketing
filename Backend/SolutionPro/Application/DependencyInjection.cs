using Microsoft.Extensions.DependencyInjection;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Features.Catalog;
using SolutionPro.Application.Features.CurrentActions;
using SolutionPro.Application.Features.Dashboard;
using SolutionPro.Application.Features.Organization;
using SolutionPro.Application.Features.ServiceRequests;
using SolutionPro.Application.Features.Tasks;
using SolutionPro.Application.Features.WorkLogs;

namespace SolutionPro.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<ICatalogService, ServiceCatalogService>();
        services.AddScoped<IOrganizationService, OrganizationService>();
        services.AddScoped<ITeamService, TeamService>();
        services.AddScoped<IServiceRequestService, ServiceRequestService>();
        services.AddScoped<IWorkTaskService, WorkTaskService>();
        services.AddScoped<IWorkLogService, WorkLogService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<ICurrentActionService, CurrentActionService>();
        services.AddScoped<IPositionService, PositionService>();
        services.AddScoped<IUserSkillService, UserSkillService>();

        return services;
    }
}
