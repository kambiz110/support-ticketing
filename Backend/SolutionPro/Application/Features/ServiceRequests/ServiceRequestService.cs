using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Requests;

namespace SolutionPro.Application.Features.ServiceRequests;

public class ServiceRequestService : IServiceRequestService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly TimeProvider _timeProvider;

    public ServiceRequestService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IUserDirectory users,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _users = users;
        _timeProvider = timeProvider;
    }

    private Guid CurrentUserId =>
        _currentUser.UserId ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

    private bool IsReviewer => _currentUser.IsInRole(AppRoles.ITManager) || _currentUser.IsInRole(AppRoles.SystemAdministrator);

    private bool IsSupervisor => _currentUser.IsInRole(AppRoles.ITSupervisor);

    private bool IsStaff =>
        IsReviewer || IsSupervisor || _currentUser.IsInRole(AppRoles.ITExpert) || _currentUser.IsInRole(AppRoles.Auditor);

    public async Task<PagedResult<ServiceRequestListItemDto>> GetListAsync(
        ServiceRequestQuery query,
        CancellationToken cancellationToken)
    {
        var requests = _db.ServiceRequests.AsNoTracking();

        // Row-level scope: requesters only ever see their own requests, experts only what is assigned
        // to them, managers/supervisors/auditors see everything.
        if (!IsStaff || query.OnlyMine)
        {
            requests = requests.Where(r => r.RequesterId == CurrentUserId);
        }
        else if (!IsReviewer && !IsSupervisor && !_currentUser.IsInRole(AppRoles.Auditor))
        {
            requests = requests.Where(r => r.Assignments.Any(a =>
                a.IsCurrent && (a.AssignedToUserId == CurrentUserId ||
                                _db.TeamMembers.Any(m => m.TeamId == a.AssignedToTeamId && m.UserId == CurrentUserId && m.IsActive))));
        }

        if (query.OnlyAssignedToMe)
        {
            requests = requests.Where(r => r.Assignments.Any(a =>
                a.IsCurrent && (a.AssignedToUserId == CurrentUserId ||
                                _db.TeamMembers.Any(m => m.TeamId == a.AssignedToTeamId && m.UserId == CurrentUserId && m.IsActive))));
        }

        if (query.Status.HasValue)
        {
            requests = requests.Where(r => r.Status == query.Status.Value);
        }

        if (query.Priority.HasValue)
        {
            requests = requests.Where(r => r.Priority == query.Priority.Value);
        }

        if (query.ServiceCategoryId.HasValue)
        {
            requests = requests.Where(r => r.ServiceCategoryId == query.ServiceCategoryId.Value);
        }

        if (query.OverdueOnly)
        {
            var today = _timeProvider.GetUtcNow().UtcDateTime.Date;
            requests = requests.Where(r => r.RequiredDate != null && r.RequiredDate < today &&
                                           r.Status != ServiceRequestStatus.Closed &&
                                           r.Status != ServiceRequestStatus.Rejected);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            requests = requests.Where(r => r.Subject.Contains(search) || r.RequestNumber.Contains(search));
        }

        var totalCount = await requests.CountAsync(cancellationToken);

        var page = await requests
            .OrderByDescending(r => r.Priority)
            .ThenByDescending(r => r.RequestedAt)
            .Skip(query.Skip)
            .Take(query.PageSize)
            .Select(r => new
            {
                r.Id,
                r.RequestNumber,
                r.Subject,
                r.Status,
                r.Priority,
                r.ServiceCategoryId,
                CategoryName = r.ServiceCategoryId == Guid.Empty
                    ? string.Empty
                    : _db.ServiceCategories.Where(c => c.Id == r.ServiceCategoryId).Select(c => c.Name).FirstOrDefault() ?? string.Empty,
                TypeName = _db.ServiceTypes.Where(t => t.Id == r.ServiceTypeId).Select(t => t.Name).FirstOrDefault() ?? string.Empty,
                r.RequesterId,
                r.OrganizationalUnitId,
                UnitName = _db.OrganizationalUnits.Where(u => u.Id == r.OrganizationalUnitId).Select(u => u.Name).FirstOrDefault() ?? string.Empty,
                r.RequestedAt,
                r.RequiredDate,
                CurrentAssignment = r.Assignments
                    .Where(a => a.IsCurrent)
                    .Select(a => new { a.AssignedToUserId, a.AssignedToTeamId, a.DueAt })
                    .FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        var userIds = page.Select(p => p.RequesterId)
            .Concat(page.Where(p => p.CurrentAssignment != null && p.CurrentAssignment.AssignedToUserId.HasValue)
                .Select(p => p.CurrentAssignment!.AssignedToUserId!.Value))
            .Distinct()
            .ToList();

        var users = await _users.GetByIdsAsync(userIds, cancellationToken);

        var teamIds = page
            .Where(p => p.CurrentAssignment?.AssignedToTeamId != null)
            .Select(p => p.CurrentAssignment!.AssignedToTeamId!.Value)
            .Distinct()
            .ToList();

        var teamNames = teamIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _db.Teams.AsNoTracking()
                .Where(t => teamIds.Contains(t.Id))
                .Select(t => new { t.Id, t.Name })
                .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

        var items = page.Select(p => new ServiceRequestListItemDto
        {
            Id = p.Id,
            RequestNumber = p.RequestNumber,
            Subject = p.Subject,
            Status = p.Status,
            Priority = p.Priority,
            ServiceCategoryId = p.ServiceCategoryId,
            ServiceCategoryName = p.CategoryName,
            ServiceTypeName = p.TypeName,
            RequesterId = p.RequesterId,
            RequesterName = users.TryGetValue(p.RequesterId, out var requester) ? requester.FullName : string.Empty,
            OrganizationalUnitId = p.OrganizationalUnitId,
            OrganizationalUnitName = p.UnitName,
            RequestedAt = p.RequestedAt,
            RequiredDate = p.RequiredDate,
            CurrentAssigneeName = ResolveAssigneeName(p.CurrentAssignment?.AssignedToUserId, p.CurrentAssignment?.AssignedToTeamId, users, teamNames),
            AssignmentDueAt = p.CurrentAssignment?.DueAt
        }).ToList();

        return new PagedResult<ServiceRequestListItemDto>
        {
            Items = items,
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<ServiceRequestDetailDto> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var request = await _db.ServiceRequests
            .AsNoTracking()
            .Include(r => r.Assignments)
            .Include(r => r.Comments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        EnsureCanView(request);

        return await BuildDetailAsync(request, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> CreateAsync(
        CreateServiceRequestRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Subject))
        {
            throw new DomainException("موضوع درخواست الزامی است.");
        }

        if (string.IsNullOrWhiteSpace(request.Description))
        {
            throw new DomainException("شرح درخواست الزامی است.");
        }

        var type = await _db.ServiceTypes
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == request.ServiceTypeId, cancellationToken)
            ?? throw new NotFoundException("نوع خدمت", request.ServiceTypeId);

        if (type.ServiceCategoryId != request.ServiceCategoryId)
        {
            throw new DomainException("نوع خدمت انتخاب‌شده به دسته‌بندی اعلام‌شده تعلق ندارد.");
        }

        var unitId = request.OrganizationalUnitId
                     ?? (await _users.GetByIdAsync(CurrentUserId, cancellationToken)).OrganizationalUnitId
                     ?? throw new DomainException("واحد سازمانی درخواست‌دهنده مشخص نیست.");

        var unitExists = await _db.OrganizationalUnits.AnyAsync(u => u.Id == unitId, cancellationToken);
        if (!unitExists)
        {
            throw new NotFoundException("واحد سازمانی", unitId);
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var requestNumber = await NextRequestNumberAsync(now, cancellationToken);

        var entity = ServiceRequest.Create(
            requestNumber,
            request.Subject,
            request.Description,
            CurrentUserId,
            unitId,
            request.ServiceCategoryId,
            request.ServiceTypeId,
            request.Priority,
            request.RequiredDate,
            now);

        _db.ServiceRequests.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> AssignAsync(
        Guid id,
        AssignServiceRequestRequest request,
        CancellationToken cancellationToken)
    {
        EnsureReviewer();

        var entity = await _db.ServiceRequests
            .Include(r => r.Assignments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        if (entity.Status is ServiceRequestStatus.Closed or ServiceRequestStatus.Rejected)
        {
            throw new DomainException("درخواست بسته یا ردشده قابل ارجاع نیست.");
        }

        if (request.AssignedToUserId.HasValue)
        {
            await _users.GetByIdAsync(request.AssignedToUserId.Value, cancellationToken);
        }

        if (request.AssignedToTeamId.HasValue)
        {
            var teamExists = await _db.Teams
                .AnyAsync(t => t.Id == request.AssignedToTeamId.Value && t.IsActive, cancellationToken);
            if (!teamExists)
            {
                throw new NotFoundException("گروه تخصصی", request.AssignedToTeamId.Value);
            }
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.Assign(CurrentUserId, request.AssignedToUserId, request.AssignedToTeamId, request.DueAt, request.Note, now);

        if (entity.Status is ServiceRequestStatus.Submitted or ServiceRequestStatus.UnderReview)
        {
            entity.TransitionTo(ServiceRequestStatus.Approved, CurrentUserId, now, "تأیید و ارجاع درخواست");
        }

        if (entity.Status == ServiceRequestStatus.Approved)
        {
            entity.TransitionTo(ServiceRequestStatus.Assigned, CurrentUserId, now);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> ChangeStatusAsync(
        Guid id,
        ChangeServiceRequestStatusRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.ServiceRequests
            .Include(r => r.History)
            .Include(r => r.Assignments)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        EnsureCanChangeStatus(entity);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.TransitionTo(request.TargetStatus, CurrentUserId, now, request.Reason);

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> AcceptAsync(Guid id, CancellationToken cancellationToken)
    {
        var entity = await _db.ServiceRequests
            .Include(r => r.Assignments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.AcceptAssignment(CurrentUserId, now);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<RequestCommentDto> AddCommentAsync(
        Guid id,
        AddRequestCommentRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Body))
        {
            throw new DomainException("متن توضیح الزامی است.");
        }

        var entity = await _db.ServiceRequests
            .AsNoTracking()
            .Include(r => r.Assignments)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        EnsureCanView(entity);

        if (request.IsInternal && !IsStaff)
        {
            throw new ForbiddenAccessException("ثبت یادداشت داخلی تنها برای کارکنان فناوری اطلاعات مجاز است.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var comment = new RequestComment
        {
            ServiceRequestId = entity.Id,
            AuthorUserId = CurrentUserId,
            Body = request.Body.Trim(),
            IsInternal = request.IsInternal,
            CreatedAt = now
        };

        _db.RequestComments.Add(comment);
        _db.RequestHistories.Add(new RequestHistory
        {
            ServiceRequestId = entity.Id,
            Action = HistoryAction.Commented,
            PerformedByUserId = CurrentUserId,
            Note = null,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        var author = await _users.GetByIdAsync(CurrentUserId, cancellationToken);

        return new RequestCommentDto
        {
            Id = comment.Id,
            AuthorUserId = comment.AuthorUserId,
            AuthorName = author.FullName,
            Body = comment.Body,
            IsInternal = comment.IsInternal,
            CreatedAt = comment.CreatedAt
        };
    }

    private async Task<ServiceRequestDetailDto> BuildDetailAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        var userIds = request.Assignments.SelectMany(a => new[] { a.AssignedByUserId })
            .Concat(request.Assignments.Where(a => a.AssignedToUserId.HasValue).Select(a => a.AssignedToUserId!.Value))
            .Concat(request.Comments.Select(c => c.AuthorUserId))
            .Concat(request.History.Select(h => h.PerformedByUserId))
            .Append(request.RequesterId)
            .Distinct()
            .ToList();

        var users = await _users.GetByIdsAsync(userIds, cancellationToken);

        var teamIds = request.Assignments.Where(a => a.AssignedToTeamId.HasValue)
            .Select(a => a.AssignedToTeamId!.Value).Distinct().ToList();

        var teamNames = await _db.Teams.AsNoTracking()
            .Where(t => teamIds.Contains(t.Id))
            .Select(t => new { t.Id, t.Name })
            .ToDictionaryAsync(t => t.Id, t => t.Name, cancellationToken);

        var categoryName = await _db.ServiceCategories.AsNoTracking()
            .Where(c => c.Id == request.ServiceCategoryId).Select(c => c.Name).FirstOrDefaultAsync(cancellationToken) ?? string.Empty;
        var typeName = await _db.ServiceTypes.AsNoTracking()
            .Where(t => t.Id == request.ServiceTypeId).Select(t => t.Name).FirstOrDefaultAsync(cancellationToken) ?? string.Empty;
        var unitName = await _db.OrganizationalUnits.AsNoTracking()
            .Where(u => u.Id == request.OrganizationalUnitId).Select(u => u.Name).FirstOrDefaultAsync(cancellationToken) ?? string.Empty;

        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);

        // Requesters must never receive internal staff notes.
        var comments = request.Comments
            .Where(c => IsStaff || !c.IsInternal)
            .OrderBy(c => c.CreatedAt)
            .Select(c => new RequestCommentDto
            {
                Id = c.Id,
                AuthorUserId = c.AuthorUserId,
                AuthorName = users.TryGetValue(c.AuthorUserId, out var author) ? author.FullName : string.Empty,
                Body = c.Body,
                IsInternal = c.IsInternal,
                CreatedAt = c.CreatedAt
            })
            .ToList();

        return new ServiceRequestDetailDto
        {
            Id = request.Id,
            RequestNumber = request.RequestNumber,
            Subject = request.Subject,
            Description = request.Description,
            Status = request.Status,
            Priority = request.Priority,
            ServiceCategoryId = request.ServiceCategoryId,
            ServiceCategoryName = categoryName,
            ServiceTypeName = typeName,
            RequesterId = request.RequesterId,
            RequesterName = users.TryGetValue(request.RequesterId, out var requester) ? requester.FullName : string.Empty,
            OrganizationalUnitId = request.OrganizationalUnitId,
            OrganizationalUnitName = unitName,
            RequestedAt = request.RequestedAt,
            RequiredDate = request.RequiredDate,
            ResolvedAt = request.ResolvedAt,
            ClosedAt = request.ClosedAt,
            CurrentAssigneeName = ResolveAssigneeName(current?.AssignedToUserId, current?.AssignedToTeamId, users, teamNames),
            AssignmentDueAt = current?.DueAt,
            Assignments = request.Assignments
                .OrderByDescending(a => a.AssignedAt)
                .Select(a => new RequestAssignmentDto
                {
                    Id = a.Id,
                    AssignedToUserId = a.AssignedToUserId,
                    AssignedToTeamId = a.AssignedToTeamId,
                    AssignedToName = ResolveAssigneeName(a.AssignedToUserId, a.AssignedToTeamId, users, teamNames),
                    AssignedByName = users.TryGetValue(a.AssignedByUserId, out var by) ? by.FullName : string.Empty,
                    AssignedAt = a.AssignedAt,
                    DueAt = a.DueAt,
                    Note = a.Note,
                    AcceptedAt = a.AcceptedAt,
                    CompletedAt = a.CompletedAt,
                    IsCurrent = a.IsCurrent
                }).ToList(),
            Comments = comments,
            History = request.History
                .OrderByDescending(h => h.CreatedAt)
                .Select(h => new RequestHistoryDto
                {
                    Id = h.Id,
                    Action = h.Action,
                    FromStatus = h.FromStatus,
                    ToStatus = h.ToStatus,
                    PerformedByName = users.TryGetValue(h.PerformedByUserId, out var performer) ? performer.FullName : string.Empty,
                    Note = h.Note,
                    CreatedAt = h.CreatedAt
                }).ToList(),
            RelatedTaskIds = await _db.WorkTasks.AsNoTracking()
                .Where(t => t.RelatedRequestId == request.Id)
                .Select(t => t.Id)
                .ToListAsync(cancellationToken)
        };
    }

    private void EnsureCanView(ServiceRequest request)
    {
        if (IsStaff)
        {
            return;
        }

        if (request.RequesterId != CurrentUserId)
        {
            throw new ForbiddenAccessException("دسترسی به این درخواست مجاز نیست.");
        }
    }

    private void EnsureReviewer()
    {
        if (!IsReviewer)
        {
            throw new ForbiddenAccessException("ارجاع درخواست تنها برای رئیس اداره یا مدیر سامانه مجاز است.");
        }
    }

    private void EnsureCanChangeStatus(ServiceRequest request)
    {
        if (IsReviewer || IsSupervisor)
        {
            return;
        }

        var target = request.Status;
        var assignedToMe = request.Assignments.Any(a =>
            a.IsCurrent && (a.AssignedToUserId == CurrentUserId || a.AssignedToTeamId != null));

        if (assignedToMe && target is ServiceRequestStatus.InProgress or ServiceRequestStatus.Resolved or ServiceRequestStatus.OnHold)
        {
            return;
        }

        throw new ForbiddenAccessException("شما مجوز تغییر وضعیت این درخواست را ندارید.");
    }

    private static string ResolveAssigneeName(
        Guid? userId,
        Guid? teamId,
        IReadOnlyDictionary<Guid, UserSummaryDto> users,
        IReadOnlyDictionary<Guid, string> teamNames)
    {
        if (userId.HasValue && users.TryGetValue(userId.Value, out var user))
        {
            return user.FullName;
        }

        if (teamId.HasValue && teamNames.TryGetValue(teamId.Value, out var teamName))
        {
            return teamName;
        }

        return string.Empty;
    }

    private async Task<string> NextRequestNumberAsync(DateTime now, CancellationToken cancellationToken)
    {
        var prefix = $"SR-{now.Year}-";
        var last = await _db.ServiceRequests
            .AsNoTracking()
            .Where(r => r.RequestNumber.StartsWith(prefix))
            .OrderByDescending(r => r.RequestNumber)
            .Select(r => r.RequestNumber)
            .FirstOrDefaultAsync(cancellationToken);

        var next = 1;
        if (last is not null && int.TryParse(last[prefix.Length..], out var parsed))
        {
            next = parsed + 1;
        }

        return $"{prefix}{next:D5}";
    }
}
