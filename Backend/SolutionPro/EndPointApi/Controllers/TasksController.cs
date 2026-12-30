using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Models;
using SolutionPro.Application.Features.Tasks;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/tasks")]
[Authorize(Roles = AppRoles.StaffRoles)]
public class TasksController : ControllerBase
{
    private readonly IWorkTaskService _tasks;

    public TasksController(IWorkTaskService tasks) => _tasks = tasks;

    [HttpGet]
    public async Task<ActionResult<PagedResult<WorkTaskListItemDto>>> GetList(
        [FromQuery] WorkTaskQuery query,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.GetListAsync(query, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<WorkTaskDetailDto>> GetById(Guid id, CancellationToken cancellationToken) =>
        Ok(await _tasks.GetByIdAsync(id, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkTaskDetailDto>> Create(
        CreateWorkTaskRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _tasks.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkTaskDetailDto>> Update(
        Guid id,
        UpdateWorkTaskRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.UpdateAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/assignments")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkTaskDetailDto>> Assign(
        Guid id,
        AssignWorkTaskRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.AssignAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}/assignments/{assignmentId:guid}")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkTaskDetailDto>> RemoveAssignment(
        Guid id,
        Guid assignmentId,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.RemoveAssignmentAsync(id, assignmentId, cancellationToken));

    [HttpPost("{id:guid}/status")]
    public async Task<ActionResult<WorkTaskDetailDto>> ChangeStatus(
        Guid id,
        ChangeWorkTaskStatusRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.ChangeStatusAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/return-higher")]
    public async Task<ActionResult<WorkTaskDetailDto>> ReturnToHigherLevel(
        Guid id,
        ReturnTaskRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.ReturnToHigherLevelAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/resume")]
    [Authorize(Roles = AppRoles.SupervisorRoles)]
    public async Task<ActionResult<WorkTaskDetailDto>> Resume(
        Guid id,
        ResumeTaskRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.ResumeAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/progress")]
    public async Task<ActionResult<WorkTaskDetailDto>> SetProgress(
        Guid id,
        SetTaskProgressRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _tasks.SetProgressAsync(id, request, cancellationToken));
}
