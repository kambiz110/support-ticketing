using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Features.Catalog;

namespace SolutionPro.EndPointApi.Controllers;

[ApiController]
[Route("api/v1/service-categories")]
[Authorize]
public class ServiceCategoriesController : ControllerBase
{
    private readonly ICatalogService _catalog;

    public ServiceCategoriesController(ICatalogService catalog) => _catalog = catalog;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ServiceCategoryDto>>> GetList(
        [FromQuery] CategoryQuery query,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.GetCategoriesAsync(query, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<ServiceCategoryDto>> Create(
        SaveServiceCategoryRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.CreateCategoryAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<ServiceCategoryDto>> Update(
        Guid id,
        SaveServiceCategoryRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.UpdateCategoryAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _catalog.DeleteCategoryAsync(id, cancellationToken);
        return NoContent();
    }
}

[ApiController]
[Route("api/v1/service-types")]
[Authorize]
public class ServiceTypesController : ControllerBase
{
    private readonly ICatalogService _catalog;

    public ServiceTypesController(ICatalogService catalog) => _catalog = catalog;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ServiceTypeDto>>> GetList(
        [FromQuery] Guid? categoryId,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.GetTypesAsync(categoryId, cancellationToken));

    [HttpPost]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<ServiceTypeDto>> Create(
        SaveServiceTypeRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.CreateTypeAsync(request, cancellationToken));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<ActionResult<ServiceTypeDto>> Update(
        Guid id,
        SaveServiceTypeRequest request,
        CancellationToken cancellationToken) =>
        Ok(await _catalog.UpdateTypeAsync(id, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = AppRoles.ManagerRoles)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        await _catalog.DeleteTypeAsync(id, cancellationToken);
        return NoContent();
    }
}
