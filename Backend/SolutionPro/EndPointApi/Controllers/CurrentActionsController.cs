using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.CurrentActions;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/current-actions")]
[Authorize(Roles = AppRoles.CurrentActionRoles)]
public class CurrentActionsController : ControllerBase
{
    private readonly ICurrentActionService _currentActions;

    public CurrentActionsController(ICurrentActionService currentActions) => _currentActions = currentActions;

    [HttpGet]
    public async Task<ActionResult<CurrentActionsDto>> GetCurrentActions(
        [FromQuery] int? take,
        CancellationToken cancellationToken) =>
        Ok(await _currentActions.GetCurrentActionsAsync(take, cancellationToken));
}
