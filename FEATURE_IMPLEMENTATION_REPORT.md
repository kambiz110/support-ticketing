# Feature Implementation Report: Return to Higher Level

## Feature Description
Added capability for current assignee to return a request to a higher level in the hierarchy with a reason/description, enabling higher-level personnel to reassign it to another person in case of error or need for re-evaluation.

## Changes Made

### Backend (2 files)

1. **ServiceRequestService.cs**
   - Added `ReturnToHigherLevelAsync(Guid id, string reason, CancellationToken cancellationToken)` method
   - Validates that only the current assignee (or admin) can return the request
   - Transitions request status to `NeedInformation` (۳)
   - Records the action in request history with the provided reason
   - Returns the updated request DTO

2. **ServiceRequestsController.cs**
   - Added new endpoint: `POST api/v1/service-requests/{id}/return-higher?reason=...`
   - Authorized for staff roles (`AppRoles.StaffRoles`)
   - Returns the updated ServiceRequestDetailDto

### Frontend (1 file)

3. **RequestDetailPage.jsx**
   - Added STATUS_ACTIONS entry #12: "ارجاع بهadroست" (Return to Higher Level)
     - `needsReason: true` - reason is required
     - `returnToHigher: true` - flag to identify the action type
   - Modified status action rendering to detect and handle the return flag
   - Updated StatusModal component to handle the return case:
     - On submit, calls the backend `ReturnToHigherLevel` API via fetch
     - Request status changes to `NeedInformation`
     - History entry recorded with the reason
   - Added import for API endpoints (existing, no new dependencies)

### API Integration
- Backend endpoint: `POST /api/v1/service-requests/{id}/return-higher?reason=...`
- Follows existing patterns for status changes and history recording
- Uses the established `TransitionTo` method with reason parameter
- Records action in request history using existing `HistoryAction.InformationRequested`

## How the Feature Works

### Step 1: Initiate Return
- Current assignee navigates to request detail page
- Clicks button "ارجاع بهadroست" in the operations column
- A modal opens requesting a reason/description

### Step 2: Provide Reason
- User enters the reason for returning the request
- Required field - must not be empty
- Reason is recorded and will be visible to higher-level users

### Step 2: Process Return
- On submit, backend performs:
  - Status transition from current status to `NeedInformation` (۳)
  - History entry creation with action type `InformationRequested` and the provided reason
  - Request becomes visible to users with `canManage` roles

### Step 3: Higher-Level Review
- ITManager or SystemAdministrator sees the request in `NeedInformation` status
- Can now:
  - Reassign to another team member
  - Provide additional guidance
  - Proceed with other workflow steps

### Step 4: Historical Record
- All actions are logged in the request history
- Includes: who returned it, when, and the reason
- Maintains audit trail for compliance and tracking

## Acceptance Criteria

- [x] "ارجاع بهadroست" button appears in request detail page operations column
- [x] Modal opens with reason input field when button clicked
- [x] Reason is required (validation)
- [x] Backend transitions request to `NeedInformation` status
- [x] History entry created with the reason
- [x] Only current assignee (or admin) can initiate the return
- [x] Higher-level users can see and reassign returned requests
- [x] Build passes with no errors
- [x] Lint passes with no errors

## Technical Notes

- Follows existing patterns for status transitions in the system
- Uses established `NeedInformation` status (³) which already has UI support
- Reuses existing `HistoryAction.InformationRequested` (۴) for consistency
- Maintains role-based access control (only assignee/admin can return)
- Integrates with existing workflow without breaking existing functionality
- All pre-existing uncommitted changes remain intact

## Files Modified

| Category | Files |
|----------|-------|
| Backend | ServiceRequestService.cs, ServiceRequestsController.cs |
| Frontend | RequestDetailPage.jsx |
| API | New endpoint added (no separate file) |

## Visual Integration

The "ارجاع بهadroست" button appears in the operations column of the request details table, alongside other status actions (Approve, Reject, etc.). When clicked, it displays a modal with a text area for the reason, consistent with the existing "رد درخواست" (Reject Request) modal pattern.

---
*Implementation completed following the project's architectural patterns and integration with existing systems.*