using Microsoft.EntityFrameworkCore;
using SolutionPro.Application.Common.Authorization;
using SolutionPro.Application.Common.Exceptions;
using SolutionPro.Application.Common.Interfaces;
using SolutionPro.Application.Common.Models;
using SolutionPro.Application.Features.Tasks;
using SolutionPro.Domain.Common;
using SolutionPro.Domain.Enums;
using SolutionPro.Domain.Requests;
using SolutionPro.Domain.Tasks;

namespace SolutionPro.Application.Features.ServiceRequests;

public class ServiceRequestService : IServiceRequestService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserDirectory _users;
    private readonly IWorkTaskService _tasks;
    private readonly TimeProvider _timeProvider;

    public ServiceRequestService(
        IApplicationDbContext db,
        ICurrentUserService currentUser,
        IUserDirectory users,
        IWorkTaskService tasks,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _users = users;
        _tasks = tasks;
        _timeProvider = timeProvider;
    }

    private Guid CurrentUserId =>
        _currentUser.UserId ?? throw new ForbiddenAccessException("کاربر جاری شناسایی نشد.");

    private bool IsReviewer => _currentUser.IsInRole(AppRoles.ITManager) || _currentUser.IsInRole(AppRoles.SystemAdministrator);

    private bool IsSupervisor => _currentUser.IsInRole(AppRoles.ITSupervisor);

    private bool IsStaff =>
        IsReviewer || IsSupervisor || _currentUser.IsInRole(AppRoles.ITExpert) || _currentUser.IsInRole(AppRoles.Auditor);

    private bool CanApproveWork =>
        IsReviewer || IsSupervisor;

    public async Task<PagedResult<ServiceRequestListItemDto>> GetListAsync(
        ServiceRequestQuery query,
        CancellationToken cancellationToken)
    {
        // Row-level scope mirrors reports/dashboard: managers see all, supervisors see their active
        // groups, experts see only work directly assigned to them or submitted by them, and other
        // accounts see only their own requests.
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        var requests = scope.ApplyRequestScope(_db.ServiceRequests.AsNoTracking(), CurrentUserId);

        if (query.OnlyMine)
        {
            requests = requests.Where(r => r.RequesterId == CurrentUserId);
        }

        if (query.OnlyAssignedToMe)
        {
            requests = requests.Where(r => r.Assignments.Any(a =>
                a.IsCurrent && a.AssignedToUserId == CurrentUserId));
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
                r.VisitDate,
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
            AssignmentDueAt = p.CurrentAssignment?.DueAt,
            VisitDate = p.VisitDate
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

        await EnsureCanViewAsync(request, cancellationToken);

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

        if (!type.IsActive)
        {
            throw new DomainException("نوع خدمت انتخاب‌شده غیرفعال است.");
        }

        var categoryIsActive = await _db.ServiceCategories
            .AnyAsync(c => c.Id == request.ServiceCategoryId && c.IsActive, cancellationToken);

        if (!categoryIsActive)
        {
            throw new DomainException("دسته‌بندی خدمت انتخاب‌شده غیرفعال است.");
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
        var entity = await _db.ServiceRequests
            .Include(r => r.Assignments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        if (entity.Status is ServiceRequestStatus.Closed or ServiceRequestStatus.Rejected or ServiceRequestStatus.Resolved)
        {
            throw new DomainException("درخواست بسته، ردشده یا رفع‌شده قابل ارجاع نیست.");
        }

        if (entity.Status == ServiceRequestStatus.NeedInformation)
        {
            throw new DomainException("درخواست نیازمند اطلاعات است؛ ابتدا آن را بررسی و تأیید کنید.");
        }

        await EnsureCanReferAsync(entity, cancellationToken);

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

        if (!IsReviewer)
        {
            // A team leader may only route inside their own group, never to another team.
            var currentTeamId = entity.Assignments.FirstOrDefault(a => a.IsCurrent)?.AssignedToTeamId
                ?? throw new ForbiddenAccessException("ارجاع فعلی این درخواست به گروه شما نیست.");

            if (request.AssignedToTeamId != currentTeamId)
            {
                throw new ForbiddenAccessException("سرگروه تنها می‌تواند به اعضای گروه خود ارجاع دهد.");
            }

            if (request.AssignedToUserId.HasValue)
            {
                var isMember = await _db.TeamMembers.AnyAsync(
                    m => m.TeamId == currentTeamId && m.UserId == request.AssignedToUserId.Value && m.IsActive,
                    cancellationToken);

                if (!isMember)
                {
                    throw new ForbiddenAccessException("کارشناس انتخاب‌شده عضو فعال گروه شما نیست.");
                }
            }
            else
            {
                throw new DomainException("برای ارجاع به زیرمجموعه، یک کارشناس از گروه خود انتخاب کنید.");
            }
        }

        if (!request.DueAt.HasValue)
        {
            throw new DomainException("تاریخ سررسید ارجاع الزامی است.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        // The manager may leave the visit date empty; a blank referral keeps an existing date
        // and lets the team leader or the assigned expert set it later.
        if (request.VisitDate.HasValue)
        {
            entity.VisitDate = request.VisitDate.Value.Date;
        }
        entity.Assign(
            CurrentUserId,
            request.AssignedToUserId,
            request.AssignedToTeamId,
            request.DueAt,
            request.EstimatedHours,
            request.Note,
            request.IsMandatoryAcceptance,
            now);

        if (entity.Status is ServiceRequestStatus.Submitted or ServiceRequestStatus.UnderReview)
        {
            entity.TransitionTo(ServiceRequestStatus.Approved, CurrentUserId, now, "تأیید و ارجاع درخواست");
        }

        if (entity.Status is ServiceRequestStatus.Approved or ServiceRequestStatus.Reopened)
        {
            entity.TransitionTo(ServiceRequestStatus.Assigned, CurrentUserId, now);
        }
        else if (entity.Status is ServiceRequestStatus.InProgress or ServiceRequestStatus.OnHold)
        {
            // A new assignee starts from zero: the previous worker may have progressed or paused.
            entity.TransitionTo(ServiceRequestStatus.Assigned, CurrentUserId, now);
        }

        // One open task per request keeps a single performance ledger. Reuse it on every referral and
        // create it only when the request has no open task yet.
        var openTask = await _db.WorkTasks
            .Include(t => t.Assignments)
            .Where(t => t.RelatedRequestId == entity.Id &&
                        t.Status != WorkTaskStatus.Completed &&
                        t.Status != WorkTaskStatus.Verified &&
                        t.Status != WorkTaskStatus.Cancelled)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        if (openTask is not null)
        {
            openTask.ApplyReferral(
                request.AssignedToTeamId,
                request.AssignedToUserId,
                CurrentUserId,
                now.Date,
                request.DueAt.Value.Date,
                request.EstimatedHours,
                entity.Priority,
                now);
        }
        else
        {
            var task = await _tasks.BuildForRequestReferralAsync(
                entity.Id,
                $"درخواست {entity.RequestNumber}: {entity.Subject}",
                entity.Description,
                request.AssignedToTeamId,
                request.AssignedToUserId,
                now.Date,
                request.DueAt.Value.Date,
                request.EstimatedHours,
                entity.Priority,
                cancellationToken);

            _db.WorkTasks.Add(task);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> SetVisitDateAsync(
        Guid id,
        SetServiceRequestVisitDateRequest request,
        CancellationToken cancellationToken)
    {
        if (!request.VisitDate.HasValue)
        {
            throw new DomainException("تاریخ حضور درخواست‌دهنده الزامی است.");
        }

        var entity = await _db.ServiceRequests
            .Include(r => r.Assignments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        await EnsureCanViewAsync(entity, cancellationToken);

        if (!IsStaff || (!IsReviewer && !await CanReferAsync(entity, cancellationToken) &&
                         !await IsCurrentAssignmentWorkerAsync(entity, cancellationToken)))
        {
            throw new ForbiddenAccessException("ثبت تاریخ حضور تنها برای سرگروه یا کارشناس مسئول مجاز است.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.SetVisitDate(request.VisitDate.Value, CurrentUserId, now);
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

        await EnsureCanChangeStatusAsync(entity, request.TargetStatus, cancellationToken);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.TransitionTo(request.TargetStatus, CurrentUserId, now, request.Reason);

        await SyncTasksOnStatusAsync(entity, request.Reason, cancellationToken);

        await _db.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ServiceRequestDetailDto> ReturnToHigherLevelAsync(
        Guid id,
        string reason,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("برای عودت درخواست به رده بالاتر، ثبت توضیح الزامی است.");
        }

        var entity = await _db.ServiceRequests
            .Include(r => r.Assignments)
            .Include(r => r.History)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken)
            ?? throw new NotFoundException("درخواست خدمت", id);

        var current = entity.Assignments.FirstOrDefault(a => a.IsCurrent)
            ?? throw new DomainException("ارجاع جاری برای این درخواست یافت نشد.");

        // A referral marked with mandatory acceptance cannot be sent back by its assignee; only a
        // manager or the system administrator may still return it.
        if (!IsReviewer && HasMandatoryAcceptance(entity))
        {
            throw new ForbiddenAccessException("این ارجاع با پذیرش اجباری ثبت شده است؛ عودت آن برای شما مجاز نیست.");
        }

        // Only the current direct assignee, a supervisor in the assigned team, or a manager can return
        // the request. Membership in the team alone must not grant an expert action on team work.
        var isAssignee = current.AssignedToUserId == CurrentUserId ||
                         (IsSupervisor &&
                          current.AssignedToTeamId.HasValue &&
                          await _db.TeamMembers.AnyAsync(
                              m => m.TeamId == current.AssignedToTeamId.Value &&
                                   m.UserId == CurrentUserId &&
                                   m.IsActive,
                              cancellationToken));
        if (!isAssignee && !IsReviewer)
        {
            throw new ForbiddenAccessException("فقط مسئول فعلی یا مدیر/مدیر سامانه می‌تواند درخواست را به رده بالاتر عودت دهد.");
        }

        // Return to OnHold so a higher-level user can review and reassign; the linked task pauses
        // with it through the shared status sync.
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.TransitionTo(ServiceRequestStatus.OnHold, CurrentUserId, now, reason.Trim());
        await SyncTasksOnStatusAsync(entity, reason.Trim(), cancellationToken);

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

        var current = entity.Assignments.FirstOrDefault(a => a.IsCurrent)
            ?? throw new DomainException("ارجاع جاری برای این درخواست یافت نشد.");

        var isTeamMember = !current.AssignedToUserId.HasValue &&
                           current.AssignedToTeamId.HasValue &&
                           (IsSupervisor || IsReviewer) &&
                           await _db.TeamMembers.AnyAsync(
                               m => m.TeamId == current.AssignedToTeamId.Value &&
                                    m.UserId == CurrentUserId &&
                                    m.IsActive,
                               cancellationToken);

        if (current.AssignedToUserId != CurrentUserId && !isTeamMember)
        {
            throw new ForbiddenAccessException("این ارجاع به شما تعلق ندارد.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        entity.AcceptAssignment(CurrentUserId, isTeamMember, now);

        var tasks = await _db.WorkTasks
            .Where(t => t.RelatedRequestId == entity.Id)
            .ToListAsync(cancellationToken);

        foreach (var task in tasks)
        {
            task.AcceptByRequest();
        }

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

        await EnsureCanViewAsync(entity, cancellationToken);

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

        var relatedTaskIds = await _db.WorkTasks.AsNoTracking()
            .Where(t => t.RelatedRequestId == request.Id)
            .Select(t => t.Id)
            .ToListAsync(cancellationToken);

        var approvedHours = relatedTaskIds.Count == 0
            ? 0m
            : await _db.WorkLogs.AsNoTracking()
                .Where(w => relatedTaskIds.Contains(w.WorkTaskId) &&
                            w.ApprovalStatus == WorkLogApprovalStatus.Approved)
                .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        var pendingHours = relatedTaskIds.Count == 0
            ? 0m
            : await _db.WorkLogs.AsNoTracking()
                .Where(w => relatedTaskIds.Contains(w.WorkTaskId) &&
                            w.ApprovalStatus == WorkLogApprovalStatus.Pending)
                .SumAsync(w => (decimal?)w.HoursSpent, cancellationToken) ?? 0m;

        var completionPercentage = relatedTaskIds.Count == 0
            ? 0
            : await _db.WorkTasks.AsNoTracking()
                .Where(t => t.RelatedRequestId == request.Id)
                .MaxAsync(t => (int?)t.CompletionPercentage, cancellationToken) ?? 0;

        var estimatedHours = current?.EstimatedHours ?? 0m;
        var isAssignmentMember = await IsCurrentAssignmentMemberAsync(request, cancellationToken);
        var canRefer = await CanReferAsync(request, cancellationToken);
        var allowedTargets = await ComputeAllowedTargetsAsync(request, cancellationToken);
        var canApproveWork = CanApproveWork;

        // A manager may leave the visit date empty on referral; the team leader or the assigned
        // expert sets it afterwards.
        var canSetVisitDate = IsStaff &&
                              (IsReviewer || canRefer ||
                               await IsCurrentAssignmentWorkerAsync(request, cancellationToken)) &&
                              request.Status is not (ServiceRequestStatus.Closed or
                                  ServiceRequestStatus.Rejected or ServiceRequestStatus.Resolved);

        // Performance is logged on the task created by the referral, so a request without one has
        // nothing to log against; a request on hold has its task paused, so logging is closed too.
        var canLogWork = IsStaff &&
                         relatedTaskIds.Count > 0 &&
                         request.Status is not (ServiceRequestStatus.Closed or ServiceRequestStatus.Rejected or ServiceRequestStatus.OnHold) &&
                         (canApproveWork || isAssignmentMember);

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
            VisitDate = request.VisitDate,
            CurrentAssignedUserId = current?.AssignedToUserId,
            CurrentAssignedTeamId = current?.AssignedToTeamId,
            EstimatedHours = estimatedHours,
            ApprovedHours = approvedHours,
            PendingHours = pendingHours,
            EffortProgressPercent = estimatedHours <= 0
                ? null
                : Math.Round(approvedHours / estimatedHours * 100m, 1),
            CompletionPercentage = completionPercentage,
            CanAssign = canRefer &&
                        request.Status is not (ServiceRequestStatus.Closed or
                            ServiceRequestStatus.Rejected or
                            ServiceRequestStatus.Resolved or
                            ServiceRequestStatus.NeedInformation),
            CanAccept = request.Status == ServiceRequestStatus.Assigned &&
                        current is not null &&
                        !current.AcceptedAt.HasValue &&
                        isAssignmentMember,
            CanLogWork = canLogWork,
            CanApproveWork = canApproveWork,
            CanChangeStatus = allowedTargets.Count > 0,
            // A request already on hold is waiting for a higher-level decision; it cannot be
            // returned again until someone resumes or reassigns it.
            CanReturnToHigher = (canApproveWork || isAssignmentMember) &&
                                current is not null &&
                                !(!IsReviewer && HasMandatoryAcceptance(request)) &&
                                request.Status is ServiceRequestStatus.Assigned or ServiceRequestStatus.InProgress,
            CanSetVisitDate = canSetVisitDate,
            AllowedTargetStatuses = allowedTargets,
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
                    EstimatedHours = a.EstimatedHours,
                    Note = a.Note,
                    AcceptedAt = a.AcceptedAt,
                    CompletedAt = a.CompletedAt,
                    IsCurrent = a.IsCurrent,
                    IsMandatoryAcceptance = a.IsMandatoryAcceptance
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
            RelatedTaskIds = relatedTaskIds
        };
    }

    private async Task EnsureCanViewAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
        if (!scope.AllowsRequest(request, CurrentUserId))
        {
            throw new ForbiddenAccessException("دسترسی به این درخواست مجاز نیست.");
        }
    }

    private async Task EnsureCanReferAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        if (await CanReferAsync(request, cancellationToken))
        {
            return;
        }

        throw new ForbiddenAccessException(
            "ارجاع این درخواست تنها برای رئیس اداره، مدیر سامانه یا سرگروه گروه جاری مجاز است.");
    }

    private async Task<bool> CanReferAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        if (IsReviewer)
        {
            return true;
        }

        if (!IsStaff)
        {
            return false;
        }

        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        if (current?.AssignedToTeamId is null)
        {
            return false;
        }

        return await _db.TeamMembers.AnyAsync(
            m => m.TeamId == current.AssignedToTeamId.Value &&
                 m.UserId == CurrentUserId &&
                 m.IsLeader &&
                 m.IsActive,
            cancellationToken);
    }

    private async Task<bool> IsCurrentAssignmentMemberAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        if (current is null)
        {
            return false;
        }

        if (current.AssignedToUserId.HasValue)
        {
            return current.AssignedToUserId == CurrentUserId;
        }

        if (current.AssignedToTeamId is null || (!IsSupervisor && !IsReviewer))
        {
            return false;
        }

        return await _db.TeamMembers.AnyAsync(
            m => m.TeamId == current.AssignedToTeamId.Value && m.UserId == CurrentUserId && m.IsActive,
            cancellationToken);
    }

    private async Task<bool> IsCurrentAssignmentWorkerAsync(ServiceRequest request, CancellationToken cancellationToken)
    {
        var current = request.Assignments.FirstOrDefault(a => a.IsCurrent);
        if (current is null)
        {
            return false;
        }

        if (current.AssignedToUserId.HasValue)
        {
            return current.AssignedToUserId == CurrentUserId;
        }

        if (current.AssignedToTeamId is null)
        {
            return false;
        }

        return await _db.TeamMembers.AnyAsync(
            m => m.TeamId == current.AssignedToTeamId.Value && m.UserId == CurrentUserId && m.IsActive,
            cancellationToken);
    }

    private async Task EnsureCanChangeStatusAsync(
        ServiceRequest request,
        ServiceRequestStatus target,
        CancellationToken cancellationToken)
    {
        if (IsReviewer)
        {
            return;
        }

        // Rejection is an intake decision; do not let a supervisor or expert bypass it from the UI.
        if (target == ServiceRequestStatus.Rejected)
        {
            throw new ForbiddenAccessException("رد درخواست تنها برای رئیس اداره یا مدیر سامانه مجاز است.");
        }

        // Mandatory acceptance forbids the assignee from pausing the request as a way of sending it back.
        if (target == ServiceRequestStatus.OnHold && HasMandatoryAcceptance(request))
        {
            throw new ForbiddenAccessException("این ارجاع با پذیرش اجباری ثبت شده است؛ توقف یا عودت آن برای شما مجاز نیست.");
        }

        if (IsSupervisor)
        {
            var scope = await DataScope.ResolveAsync(_db, _currentUser, cancellationToken);
            if (scope.AllowsRequest(request, CurrentUserId))
            {
                return;
            }

            throw new ForbiddenAccessException("تغییر وضعیت این درخواست خارج از محدوده گروه شما مجاز نیست.");
        }

        var isAssigned = await IsCurrentAssignmentMemberAsync(request, cancellationToken);
        var allowedForWorker = target is ServiceRequestStatus.InProgress
            or ServiceRequestStatus.OnHold
            or ServiceRequestStatus.Resolved
            or ServiceRequestStatus.Closed
            or ServiceRequestStatus.Reopened;

        if (isAssigned && allowedForWorker)
        {
            return;
        }

        throw new ForbiddenAccessException("شما مجوز تغییر وضعیت این درخواست را ندارید.");
    }

    private async Task<IReadOnlyList<ServiceRequestStatus>> ComputeAllowedTargetsAsync(
        ServiceRequest request,
        CancellationToken cancellationToken)
    {
        var allowed = ServiceRequest.GetAllowedTargets(request.Status);

        if (IsReviewer)
        {
            return allowed;
        }

        // A referral with mandatory acceptance cannot be paused by its assignee as a way of sending it back.
        if (HasMandatoryAcceptance(request))
        {
            allowed = allowed.Where(target => target != ServiceRequestStatus.OnHold).ToList();
        }

        if (IsSupervisor)
        {
            return allowed.Where(target => target != ServiceRequestStatus.Rejected).ToList();
        }

        var isAssigned = await IsCurrentAssignmentMemberAsync(request, cancellationToken);
        if (!isAssigned)
        {
            return Array.Empty<ServiceRequestStatus>();
        }

        var workerTargets = new[]
        {
            ServiceRequestStatus.InProgress,
            ServiceRequestStatus.OnHold,
            ServiceRequestStatus.Resolved,
            ServiceRequestStatus.Closed,
            ServiceRequestStatus.Reopened
        };

        return allowed.Where(workerTargets.Contains).ToList();
    }

    private static bool HasMandatoryAcceptance(ServiceRequest request) =>
        request.Assignments.FirstOrDefault(a => a.IsCurrent)?.IsMandatoryAcceptance == true;

    private async Task SyncTasksOnStatusAsync(
        ServiceRequest request,
        string? reason,
        CancellationToken cancellationToken)
    {
        var tasks = await _db.WorkTasks
            .Where(t => t.RelatedRequestId == request.Id)
            .ToListAsync(cancellationToken);
        var now = _timeProvider.GetUtcNow().UtcDateTime;

        foreach (var task in tasks)
        {
            switch (request.Status)
            {
                case ServiceRequestStatus.Resolved:
                case ServiceRequestStatus.Closed:
                    task.CompleteByRequest();
                    break;
                case ServiceRequestStatus.Reopened:
                    task.ReopenByRequest(CurrentUserId, now);
                    break;
                case ServiceRequestStatus.InProgress:
                    task.StartByRequest();
                    task.ResumeByRequest(CurrentUserId, now);
                    break;
                case ServiceRequestStatus.OnHold:
                    task.HoldForReview(
                        CurrentUserId,
                        string.IsNullOrWhiteSpace(reason) ? "توقف درخواست مرتبط" : $"عودت درخواست مرتبط: {reason.Trim()}",
                        now);
                    break;
            }
        }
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
