using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Models;
using SolutionPro.Application.Features.ServiceRequests;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/service-requests")]
[Authorize]
public class ServiceRequestsController : ControllerBase
{
    private readonly IServiceRequestService _requests;

    public ServiceRequestsController(IServiceRequestService requests) => _requests = requests;

    [HttpGet]
    public async Task<ActionResult<PagedResult<ServiceRequestListItemDto>>> GetList(
        [FromQuery] ServiceRequestQuery query,
        CancellationToken cancellationToken) =>
        Ok(await _requests.GetListAsync(query, cancellationToken));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ServiceRequestDetailDto>> GetById(Guid id, CancellationToken cancellationToken) =>
        Ok(await _requests.GetByIdAsync(id, cancellationToken));

    [HttpPost]
    public async Task<ActionResult<ServiceRequestDetailDto>> Create(
        CreateServiceRequestRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _requests.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPost("{id:guid}/assign")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<ServiceRequestDetailDto>> Assign(
        Guid id,
        AssignServiceRequestRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _requests.AssignAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/visit-date")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<ServiceRequestDetailDto>> SetVisitDate(
        Guid id,
        SetServiceRequestVisitDateRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _requests.SetVisitDateAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/accept")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<ServiceRequestDetailDto>> Accept(Guid id, CancellationToken cancellationToken) =>
        Ok(await _requests.AcceptAsync(id, cancellationToken));

    [HttpPost("{id:guid}/status")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<ServiceRequestDetailDto>> ChangeStatus(
        Guid id,
        ChangeServiceRequestStatusRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _requests.ChangeStatusAsync(id, request, cancellationToken));

    [HttpPost("{id:guid}/return-higher")]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<ServiceRequestDetailDto>> ReturnToHigherLevel(
        Guid id,
        [FromQuery] string reason,
        CancellationToken cancellationToken) =>
        Ok(await _requests.ReturnToHigherLevelAsync(id, reason, cancellationToken));

    [HttpPost("{id:guid}/comments")]
    public async Task<ActionResult<RequestCommentDto>> AddComment(
        Guid id,
        AddRequestCommentRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _requests.AddCommentAsync(id, request, cancellationToken));
}
