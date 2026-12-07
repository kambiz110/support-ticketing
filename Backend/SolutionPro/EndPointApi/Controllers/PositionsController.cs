using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.Organization;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/positions")]
[Authorize]
public class PositionsController : ControllerBase
{
    private readonly IPositionService _positions;
    public PositionsController(IPositionService positions) => _positions = positions;

    [HttpGet]
    [Authorize(Roles = AppRoles.StaffRoles)]
    public async Task<ActionResult<IReadOnlyList<PositionDto>>> GetList(
        [FromQuery] bool includeInactive,
        CancellationToken cancellationToken) =>
        Ok(await _positions.GetPositionsAsync(includeInactive, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<PositionDto>> Create(
        SavePositionRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _positions.CreatePositionAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<PositionDto>> Update(
        Guid id,
        SavePositionRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _positions.UpdatePositionAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _positions.DeletePositionAsync(id, cancellationToken);
        return NoContent();
    }
}
