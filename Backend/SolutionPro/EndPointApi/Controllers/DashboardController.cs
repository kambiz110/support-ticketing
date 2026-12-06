using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.Dashboard;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/dashboard")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly IDashboardService _dashboard;

    public DashboardController(IDashboardService dashboard) => _dashboard = dashboard;

    [HttpGet("summary")]
    public async Task<ActionResult<DashboardSummaryDto>> GetSummary(CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetSummaryAsync(cancellationToken));

    [HttpGet("workload")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<IReadOnlyList<WorkloadItemDto>>> GetWorkload(CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetWorkloadAsync(cancellationToken));

    [HttpGet("/api/v1/reports/requests")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<RequestStatisticsDto>> GetRequestStatistics(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetRequestStatisticsAsync(fromDate, toDate, cancellationToken));

    [HttpGet("/api/v1/reports/workload")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<IReadOnlyList<TaskEffortReportItemDto>>> GetTaskEffortReport(
        CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetTaskEffortReportAsync(cancellationToken));
}
