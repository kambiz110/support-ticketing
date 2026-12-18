using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.Dashboard;
using SolutionPro.Domain.Enums;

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
    [Authorize(Roles = AppRoles.ReportRoles)]
    public async Task<ActionResult<RequestStatisticsDto>> GetRequestStatistics(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] ServiceRequestStatus? status,
        [FromQuery] Guid? userId,
        CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetRequestStatisticsAsync(fromDate, toDate, status, userId, cancellationToken));

    [HttpGet("/api/v1/reports/users")]
    [Authorize(Roles = AppRoles.ReportRoles)]
    public async Task<ActionResult<IReadOnlyList<ReportUserOptionDto>>> GetReportUsers(
        CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetReportUserOptionsAsync(cancellationToken));

    [HttpGet("/api/v1/reports/workload")]
    [Authorize(Roles = AppRoles.ReportRoles)]
    public async Task<ActionResult<IReadOnlyList<TaskEffortReportItemDto>>> GetTaskEffortReport(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] WorkTaskStatus? status,
        [FromQuery] Guid? userId,
        CancellationToken cancellationToken) =>
        Ok(await _dashboard.GetTaskEffortReportAsync(fromDate, toDate, status, userId, cancellationToken));
}
