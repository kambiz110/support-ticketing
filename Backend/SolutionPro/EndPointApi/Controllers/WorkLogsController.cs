using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Models;
using SolutionPro.Application.Features.WorkLogs;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/work-logs")]
[Authorize(Roles = AppRoles.StaffRoles)]
public class WorkLogsController : ControllerBase
{
    private readonly IWorkLogService _workLogs;

    public WorkLogsController(IWorkLogService workLogs) => _workLogs = workLogs;

    [HttpGet]
    public async Task<ActionResult<PagedResult<WorkLogDto>>> GetList(
        [FromQuery] WorkLogQuery query,
        CancellationToken cancellationToken) =>
        Ok(await _workLogs.GetListAsync(query, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<WorkLogDto>> Create(CreateWorkLogRequest request, CancellationToken cancellationToken) =>
        Ok(await _workLogs.CreateAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<WorkLogDto>> Update(
        Guid id,
        UpdateWorkLogRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _workLogs.UpdateAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/approve")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkLogDto>> Approve(Guid id, CancellationToken cancellationToken) =>
        Ok(await _workLogs.ApproveAsync(id, cancellationToken));

    [HttpPost("{id:guid}/reject")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkLogDto>> Reject(
        Guid id,
        RejectWorkLogRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _workLogs.RejectAsync(id, request, cancellationToken));

    [HttpGet("summary/{workTaskId:guid}")]
    public async Task<ActionResult<TaskEffortSummaryDto>> GetTaskSummary(
        Guid workTaskId,
        CancellationToken cancellationToken) =>
        Ok(await _workLogs.GetTaskSummaryAsync(workTaskId, cancellationToken));
}
