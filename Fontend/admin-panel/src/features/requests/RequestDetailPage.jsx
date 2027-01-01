import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import {
  useAcceptRequestMutation,
  useAddRequestCommentMutation,
  useApproveWorkLogMutation,
  useAssignRequestMutation,
  useChangeRequestStatusMutation,
  useCreateWorkLogMutation,
  useGetRequestQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
  useGetWorkLogsQuery,
  useRejectWorkLogMutation,
  useReturnRequestToHigherMutation,
  useSetRequestVisitDateMutation,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Field, Modal, Spinner } from '../../components/ui'
import PersianDatePicker from '../../components/PersianDatePicker'
import ProgressSlider from '../../components/ProgressSlider'
import { HISTORY_ACTION, PRIORITY, REQUEST_STATUS, WORKLOG_STATUS } from '../../lib/statusMaps'
import { formatDate, formatDateTime, formatHours, formatPercent } from '../../lib/format'

const REVIEWERS = ['SystemAdministrator', 'ITManager']
const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']

// A status may be reachable in the workflow graph but still be handled by a dedicated action:
// "ارجاع‌شده" is only reached through the assign endpoint, never by a plain status change.
const STATUS_ACTIONS = {
  2: { label: 'شروع بررسی', needsReason: false },
  3: { label: 'نیازمند اطلاعات', needsReason: true },
  4: { label: 'تأیید درخواست', needsReason: false },
  6: { label: 'شروع کار', needsReason: false },
  7: { label: 'توقف کار', needsReason: false },
  8: { label: 'اعلام رفع مشکل', needsReason: false },
  9: { label: 'رد درخواست', needsReason: true, danger: true },
  10: { label: 'بستن درخواست', needsReason: false },
  11: { label: 'بازگشایی', needsReason: true },
}

function SvgIcon({ path, className = 'icon' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={path} />
    </svg>
  )
}

const ICONS = {
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  info:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  user:
    'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  orgUnit:
    'M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10z',
  calendar:
    'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z',
  clock:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  assign:
    'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  team:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  chat:
    'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z',
  send: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
  history:
    'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
  notes:
    'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  taskDoc:
    'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
  openLink:
    'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  progress:
    'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  checkCircle:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  cancel:
    'M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z',
}

export default function RequestDetailPage() {
  const { id } = useParams()
  const isReviewer = useSelector((state) => selectHasRole(state, REVIEWERS))
  const isStaff = useSelector((state) => selectHasRole(state, STAFF))

  const { data, isLoading, error } = useGetRequestQuery(id)
  const logs = useGetWorkLogsQuery({ serviceRequestId: id, pageSize: 100 }, { skip: !isStaff })
  const [assignOpen, setAssignOpen] = useState(false)
  const [statusAction, setStatusAction] = useState(null)
  const [returnOpen, setReturnOpen] = useState(false)
  const [visitDateOpen, setVisitDateOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [reviewLog, setReviewLog] = useState(null)
  const [comment, setComment] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [commentError, setCommentError] = useState('')

  const [accept, acceptState] = useAcceptRequestMutation()
  const [addComment, { isLoading: isCommenting }] = useAddRequestCommentMutation()

  if (isLoading) return <Spinner />
  if (error) return <ErrorAlert error={error} />
  if (!data) return null

  const statusTargets = (data.allowedTargetStatuses ?? []).filter((target) => target !== 5)
  const canRefer = data.canAssign
  const canReviewLogs = data.canApproveWork
  const pendingLogs = (logs.data?.items ?? []).filter((log) => log.approvalStatus === 1)
  const completionPercentage = Math.max(0, Math.min(100, Number(data.completionPercentage) || 0))

  const submitComment = async (event) => {
    event.preventDefault()
    setCommentError('')
    try {
      await addComment({ id, body: comment, isInternal }).unwrap()
      setComment('')
      setIsInternal(false)
    } catch (err) {
      setCommentError(err?.data?.detail ?? 'ثبت توضیح انجام نشد.')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <Link to="/requests" className="chip chip-muted" style={{ textDecoration: 'none' }}>
              <SvgIcon path={ICONS.back} />
              <span>بازگشت به درخواست‌ها</span>
            </Link>
            <span className="chip chip-primary">{data.requestNumber}</span>
          </div>

          <h1>{data.subject}</h1>

          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <span className="chip chip-tertiary">{data.serviceCategoryName}</span>
            <span className="chip chip-muted">{data.serviceTypeName}</span>
          </div>
        </div>

        <div className="row">
          <Badge map={REQUEST_STATUS} value={data.status} />
          <Badge map={PRIORITY} value={data.priority} />
          {data.canLogWork ? (
            <button type="button" className="btn btn-soft" onClick={() => setLogOpen(true)}>
              <SvgIcon path={ICONS.plus} />
              ثبت عملکرد
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-4">
        <div className="stat">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label">نفرساعت تخمینی</span>
            <SvgIcon path={ICONS.clock} className="icon field-icon" />
          </div>
          <div className="stat-value">{formatHours(data.estimatedHours)}</div>
          <div className="stat-note">برآورد ارجاع جاری</div>
        </div>

        <div className="stat">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label">نفرساعت تأییدشده</span>
            <SvgIcon path={ICONS.check} className="icon field-icon" />
          </div>
          <div className="stat-value">{formatHours(data.approvedHours)}</div>
          <div className="stat-note">در انتظار تأیید: {formatHours(data.pendingHours)}</div>
        </div>

        <div className="stat">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label">پیشرفت بر اساس نفرساعت</span>
            <SvgIcon path={ICONS.progress} className="icon field-icon" />
          </div>
          <div className="stat-value">{formatPercent(data.effortProgressPercent)}</div>
          <div className="stat-note">نسبت مصرف به تخمین</div>
        </div>

        <div className="stat">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label">درصد تکمیل واقعی</span>
            <SvgIcon path={ICONS.bolt} className="icon field-icon" />
          </div>
          <div className="stat-value">{formatPercent(data.completionPercentage)}</div>
          <div className="progress" style={{ marginTop: 6 }} aria-hidden="true">
            <span style={{ width: `${completionPercentage}%` }} />
          </div>
        </div>
      </div>

      <div className="detail-layout">
        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.info} />
              </span>
              <h2>اطلاعات درخواست</h2>
            </div>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.user} className="icon field-icon" />
                <span>درخواست‌دهنده</span>
              </span>
              <div className="detail-value" style={{ marginTop: 2 }}>
                <div className="user-cell">
                  <span className="avatar avatar-sm" aria-hidden="true">
                    {data.requesterName?.charAt(0) ?? '؟'}
                  </span>
                  <span className="user-cell-name">{data.requesterName}</span>
                </div>
              </div>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.orgUnit} className="icon field-icon" />
                <span>واحد سازمانی</span>
              </span>
              <span className="detail-value" style={{ marginTop: 4 }}>
                <span className="chip chip-muted">{data.organizationalUnitName}</span>
              </span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                <span>تاریخ ثبت</span>
              </span>
              <span className="detail-value">{formatDateTime(data.requestedAt)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                <span>تاریخ مورد نیاز</span>
              </span>
              <span className="detail-value">{formatDate(data.requiredDate)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.assign} className="icon field-icon" />
                <span>مسئول فعلی</span>
              </span>
              <span className="detail-value" style={{ marginTop: 4 }}>
                {data.currentAssigneeName ? (
                  <span className="chip chip-primary">{data.currentAssigneeName}</span>
                ) : (
                  <span className="muted">—</span>
                )}
              </span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.clock} className="icon field-icon" />
                <span>مهلت ارجاع</span>
              </span>
              <span className="detail-value">{formatDate(data.assignmentDueAt)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                <span>تاریخ حضور درخواست‌دهنده</span>
              </span>
              <span className="detail-value">
                <span className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  {data.visitDate ? (
                    <>
                      {formatDate(data.visitDate)}
                      {data.visitDate < new Date().toISOString().slice(0, 10) ? (
                        <span className="chip chip-danger" style={{ marginLeft: 6, fontSize: '0.75em' }}>
                          گذشته
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="chip chip-warning">در انتظار ثبت تاریخ حضور</span>
                  )}
                  {data.canSetVisitDate ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setVisitDateOpen(true)}
                    >
                      {data.visitDate ? 'ویرایش تاریخ' : 'ثبت تاریخ'}
                    </button>
                  ) : null}
                </span>
              </span>
            </div>

            <div className="detail-item span-2" style={{ gridColumn: '1 / -1' }}>
              <span className="detail-label">
                <SvgIcon path={ICONS.check} className="icon field-icon" />
                <span>زمان رفع</span>
              </span>
              <span className="detail-value">{formatDateTime(data.resolvedAt)}</span>
            </div>
          </div>

          <div
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--outline-variant)',
            }}
          >
            <div className="detail-label" style={{ marginBottom: 6 }}>
              <SvgIcon path={ICONS.notes} className="icon field-icon" />
              <span>شرح درخواست</span>
            </div>
            <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
              {data.description}
            </p>
          </div>
        </Card>

        <div className="grid" style={{ gap: 16 }}>
          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon">
                  <SvgIcon path={ICONS.bolt} />
                </span>
                <h2>اقدامات</h2>
              </div>
            </div>

            <div className="row" style={{ gap: 8 }}>
              {canRefer ? (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setAssignOpen(true)}>
                  <SvgIcon path={ICONS.assign} />
                  {data.currentAssignedTeamId && !isReviewer ? 'ارجاع به عضو گروه' : 'ارجاع / ارجاع مجدد'}
                </button>
              ) : null}

              {data.canAccept ? (
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  disabled={acceptState.isLoading}
                  onClick={() => accept(id)}
                >
                  <SvgIcon path={ICONS.check} />
                  پذیرش ارجاع
                </button>
              ) : null}

              {data.canReturnToHigher ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setReturnOpen(true)}
                >
                  <SvgIcon path={ICONS.close} />
                  عودت به رده بالاتر
                </button>
              ) : null}

              {statusTargets.map((target) => {
                const action = STATUS_ACTIONS[target]
                if (!action) return null
                return (
                  <button
                    key={target}
                    type="button"
                    className={`btn ${action.danger ? 'btn-danger' : 'btn-ghost'} btn-sm`}
                    onClick={() => setStatusAction({ target, ...action })}
                  >
                    {action.danger ? <SvgIcon path={ICONS.close} /> : null}
                    {action.label}
                  </button>
                )
              })}
            </div>

            {!canRefer && !data.canAccept && !data.canReturnToHigher && statusTargets.length === 0 ? (
              <div className="empty" style={{ marginTop: 12 }}>
                در وضعیت فعلی اقدام مجاز برای شما وجود ندارد.
              </div>
            ) : null}

            <div className="alert alert-info" style={{ marginTop: 14 }}>
              <SvgIcon path={ICONS.info} className="icon" />
              <span className="small">
                فهرست اقدام‌ها بر اساس وضعیت درخواست و دسترسی شما توسط سرور تعیین می‌شود؛ انتقال‌های غیرمجاز پذیرفته
                نمی‌شوند.
              </span>
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon">
                  <SvgIcon path={ICONS.team} />
                </span>
                <h2>تاریخچه ارجاع</h2>
              </div>
            </div>

            {data.assignments.length === 0 ? (
              <div className="empty">هنوز ارجاعی ثبت نشده است.</div>
            ) : (
              <div className="timeline">
                {data.assignments.map((assignment) => (
                  <div className="timeline-item" key={assignment.id}>
                    <span className="timeline-dot" />
                    <div>
                      <div className="small">
                        <strong>{assignment.assignedToName || '—'}</strong>
                        {assignment.isCurrent ? (
                          <span className="badge badge-primary" style={{ marginInlineStart: 8 }}>
                            جاری
                          </span>
                        ) : null}
                        {assignment.acceptedAt ? (
                          <span className="badge badge-success" style={{ marginInlineStart: 8 }}>
                            پذیرفته‌شده
                          </span>
                        ) : null}
                        {assignment.isMandatoryAcceptance ? (
                          <span className="badge badge-danger" style={{ marginInlineStart: 8 }}>
                            پذیرش اجباری
                          </span>
                        ) : null}
                      </div>
                      <div className="small muted">
                        ارجاع توسط {assignment.assignedByName} — {formatDateTime(assignment.assignedAt)} — مهلت:{' '}
                        {formatDate(assignment.dueAt)}
                        {assignment.estimatedHours > 0
                          ? ` — نفرساعت تخمینی: ${formatHours(assignment.estimatedHours)}`
                          : ''}
                      </div>
                      {assignment.note ? (
                        <div className="small" style={{ marginTop: 2 }}>
                          {assignment.note}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {isStaff ? (
        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.clock} />
              </span>
              <h2>گزارش‌های عملکرد</h2>
            </div>
          <div className="row" style={{ gap: 8 }}>
            {pendingLogs.length ? (
              <span className="chip chip-warning">{pendingLogs.length} در انتظار تأیید</span>
            ) : null}
            {logs.data?.items?.length ? (
              <span className="chip chip-muted">{logs.data.items.length} گزارش</span>
            ) : null}
          </div>
        </div>

        {logs.isLoading ? (
          <Spinner />
        ) : logs.data?.items?.length ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>تاریخ کار</th>
                  <th>کارشناس</th>
                  <th>ساعت</th>
                  <th>درصد اعلامی</th>
                  <th>شرح</th>
                  <th>وضعیت</th>
                  <th>بررسی‌کننده</th>
                  {canReviewLogs ? <th>عملیات</th> : null}
                </tr>
              </thead>
              <tbody>
                {logs.data.items.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDate(log.workDate)}</td>
                    <td>
                      <div className="user-cell">
                        <span className="avatar avatar-sm" aria-hidden="true">
                          {log.userFullName?.charAt(0) ?? '؟'}
                        </span>
                        <span className="user-cell-name">{log.userFullName}</span>
                      </div>
                    </td>
                    <td>
                      <span className="chip chip-primary">{formatHours(log.hoursSpent)}</span>
                    </td>
                    <td>
                      {log.completionPercentage === null ? (
                        <span className="muted">—</span>
                      ) : (
                        <span className="chip chip-tertiary">{formatPercent(log.completionPercentage)}</span>
                      )}
                    </td>
                    <td className="wrap">{log.description}</td>
                    <td>
                      <Badge map={WORKLOG_STATUS} value={log.approvalStatus} />
                      {log.rejectionReason ? (
                        <div className="small muted" style={{ marginTop: 4 }}>
                          دلیل: {log.rejectionReason}
                        </div>
                      ) : null}
                    </td>
                    <td>{log.approvedByName || '—'}</td>
                    {canReviewLogs ? (
                      <td>
                        {log.approvalStatus === 1 ? (
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={() => setReviewLog({ log, mode: 'approve' })}
                            >
                              تأیید
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setReviewLog({ log, mode: 'reject' })}
                            >
                              رد
                            </button>
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">گزارش عملکردی ثبت نشده است.</div>
        )}
      </Card>
      ) : null}

      <div className="grid grid-2">
        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.chat} />
              </span>
              <h2>گفت‌وگو و توضیحات</h2>
            </div>
            {data.comments.length ? (
              <span className="chip chip-muted">{data.comments.length} پیام</span>
            ) : null}
          </div>

          {data.comments.length === 0 ? (
            <div className="empty">توضیحی ثبت نشده است.</div>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {data.comments.map((item) => (
                <div key={item.id} className={`comment${item.isInternal ? ' internal' : ''}`}>
                  <div className="comment-meta">
                    <strong>{item.authorName}</strong>
                    <span>
                      {formatDateTime(item.createdAt)}
                      {item.isInternal ? ' — یادداشت داخلی' : ''}
                    </span>
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{item.body}</div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={submitComment} style={{ marginTop: 16 }}>
            {commentError ? (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                {commentError}
              </div>
            ) : null}

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.notes} className="icon field-icon" />
                  <span>توضیح جدید</span>
                </>
              }
            >
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="پیام یا توضیح خود را درباره این درخواست بنویسید…"
                required
              />
            </Field>

            {isStaff ? (
              <label className="switch" style={{ marginBottom: 12 }}>
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(event) => setIsInternal(event.target.checked)}
                />
                <span className="switch-track" aria-hidden="true" />
                <span>یادداشت داخلی (فقط برای کارکنان فناوری اطلاعات)</span>
              </label>
            ) : null}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn" disabled={isCommenting}>
                <SvgIcon path={ICONS.send} />
                {isCommenting ? 'در حال ارسال…' : 'ثبت توضیح'}
              </button>
            </div>
          </form>
        </Card>

        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.history} />
              </span>
              <h2>تاریخچه وضعیت</h2>
            </div>
          </div>

          {data.history.length === 0 ? (
            <div className="empty">تاریخچه‌ای ثبت نشده است.</div>
          ) : (
            <div className="timeline">
              {data.history.map((item) => (
                <div className="timeline-item" key={item.id}>
                  <span className="timeline-dot" />
                  <div>
                    <div className="small">
                      <strong>{HISTORY_ACTION[item.action] ?? 'اقدام'}</strong>
                      {item.toStatus ? (
                        <span style={{ marginInlineStart: 8 }}>
                          <Badge map={REQUEST_STATUS} value={item.toStatus} />
                        </span>
                      ) : null}
                    </div>
                    <div className="small muted">
                      {item.performedByName} — {formatDateTime(item.createdAt)}
                    </div>
                    {item.note ? (
                      <div className="small" style={{ marginTop: 2 }}>
                        {item.note}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {data.relatedTaskIds?.length ? (
        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.taskDoc} />
              </span>
              <h2>وظایف مرتبط</h2>
            </div>
          </div>

          <div className="row">
            {data.relatedTaskIds.map((taskId) => (
              <Link
                key={taskId}
                className="btn btn-ghost btn-sm"
                to={`/tasks/${taskId}`}
                style={{ textDecoration: 'none' }}
              >
                <SvgIcon path={ICONS.openLink} />
                مشاهده وظیفه
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {assignOpen ? (
        <AssignModal
          id={id}
          restrictedTeamId={!isReviewer ? data.currentAssignedTeamId : null}
          currentTeamId={data.currentAssignedTeamId}
          visitDate={data.visitDate}
          onClose={() => setAssignOpen(false)}
        />
      ) : null}
      {visitDateOpen ? (
        <VisitDateModal id={id} visitDate={data.visitDate} onClose={() => setVisitDateOpen(false)} />
      ) : null}
      {statusAction ? <StatusModal id={id} action={statusAction} onClose={() => setStatusAction(null)} /> : null}
      {returnOpen ? <ReturnToHigherModal id={id} onClose={() => setReturnOpen(false)} /> : null}
      {logOpen ? <WorkLogModal id={id} onClose={() => setLogOpen(false)} /> : null}
      {reviewLog ? <ReviewWorkLogModal entry={reviewLog} onClose={() => setReviewLog(null)} /> : null}
    </>
  )
}

function VisitDateModal({ id, visitDate, onClose }) {
  const [value, setValue] = useState(visitDate ? String(visitDate).slice(0, 10) : '')
  const [message, setMessage] = useState('')
  const [setVisitDate, { isLoading }] = useSetRequestVisitDateMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    if (!value) {
      setMessage('تاریخ حضور درخواست‌دهنده را انتخاب کنید.')
      return
    }
    try {
      await setVisitDate({ id, visitDate: value }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت تاریخ حضور انجام نشد.')
    }
  }

  return (
    <Modal
      title="تاریخ حضور درخواست‌دهنده"
      subtitle="تاریخ مراجعه درخواست‌دهنده به واحد IT برای اخذ خدمت."
      onClose={onClose}
    >
      {message ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
          <span>{message}</span>
        </div>
      ) : null}
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="تاریخ حضور درخواست‌دهنده" hint="این تاریخ را می‌توانید بعداً هم ویرایش کنید.">
          <PersianDatePicker value={value} onChange={setValue} required />
        </Field>
        <div className="modal-actions" style={{ marginTop: 4 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading || !value}>
            <SvgIcon path={ICONS.check} />
            {isLoading ? 'در حال ثبت…' : 'ثبت تاریخ'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function AssignModal({ id, restrictedTeamId, currentTeamId, visitDate: initialVisitDate, onClose }) {
  const isRestricted = Boolean(restrictedTeamId)
  const [teamId, setTeamId] = useState(restrictedTeamId ?? '')
  const [userId, setUserId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [visitDate, setVisitDate] = useState(
    initialVisitDate ? String(initialVisitDate).slice(0, 10) : '',
  )
  const [estimatedHours, setEstimatedHours] = useState('')
  const [note, setNote] = useState('')
  const [mandatoryAcceptance, setMandatoryAcceptance] = useState(false)
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [assignRequest, { isLoading }] = useAssignRequestMutation()
  const teams = useGetTeamsQuery({})
  const users = useGetUsersQuery({ pageSize: 500, isActive: true }, { skip: isRestricted })

  const selectedTeam = (teams.data ?? []).find((team) => team.id === teamId) ?? null
  const teamMembers = (selectedTeam?.members ?? []).filter((member) => member.isActive !== false)
  const expertOptions = teamId
    ? teamMembers.map((member) => ({
        id: member.userId,
        label: member.isLeader ? `${member.userFullName} (سرگروه)` : member.userFullName,
      }))
    : (users.data?.items ?? []).map((user) => ({ id: user.id, label: user.fullName }))

  const currentTeamName =
    (teams.data ?? []).find((team) => team.id === currentTeamId)?.name ?? 'گروه جاری'

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    setFieldErrors({})

    const errors = {}

    if (isRestricted && !userId) {
      errors.userId = 'یک کارشناس از گروه خود انتخاب کنید.'
    }
    if (!isRestricted && !teamId && !userId) {
      errors.destination = 'گروه یا کارشناس مسئول را انتخاب کنید.'
    }
    if (!dueAt) {
      errors.dueAt = 'تاریخ سررسید الزامی است.'
    }
    if (!estimatedHours) {
      errors.estimatedHours = 'نفرساعت تخمینی الزامی است.'
    } else {
      const hours = Number(estimatedHours)
      if (hours <= 0) errors.estimatedHours = 'نفرساعت تخمینی باید بزرگ‌تر از صفر باشد.'
      if (hours > 10000) errors.estimatedHours = 'نفرساعت تخمینی بیش از ۱۰۰۰۰ نباشد.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    try {
      await assignRequest({
        id,
        assignedToTeamId: teamId || null,
        assignedToUserId: userId || null,
        dueAt: dueAt || null,
        visitDate: visitDate || null,
        estimatedHours: Number(estimatedHours),
        note: note || null,
        isMandatoryAcceptance: mandatoryAcceptance,
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ارجاع انجام نشد.')
    }
  }

  return (
    <Modal
      title="ارجاع درخواست"
      subtitle={
        isRestricted
          ? 'به‌عنوان سرگروه، درخواست را به یک کارشناس فعال گروه خود ارجاع دهید.'
          : 'گروه تخصصی یا کارشناس مسئول را انتخاب و زمان‌بندی را مشخص کنید.'
      }
      icon="assign"
      size="lg"
      onClose={onClose}
    >
      {message ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <span>{message}</span>
        </div>
      ) : null}

      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Section: مقصد */}
        <div className="assign-section">
          <div className="assign-section-head">
            <span className="assign-section-icon">
              <SvgIcon path={ICONS.team} className="icon" />
            </span>
            <span className="assign-section-title">مقصد ارجاع</span>
          </div>
          <div className="assign-grid">
            {!isRestricted ? (
              <Field
                label={
                  <>
                    <SvgIcon path={ICONS.team} className="icon field-icon" />
                    <span>گروه تخصصی</span>
                  </>
                }
                hint="گروه مسئول انجام درخواست را انتخاب کنید."
              >
                <select
                  value={teamId}
                  onChange={(event) => {
                    setTeamId(event.target.value)
                    setUserId('')
                  }}
                >
                  <option value="">— انتخاب نشده —</option>
                  {(teams.data ?? [])
                    .filter((team) => team.isActive !== false)
                    .map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                </select>
                {fieldErrors.destination && (
                  <span className="field-error">{fieldErrors.destination}</span>
                )}
              </Field>
            ) : (
              <Field
                label={
                  <>
                    <SvgIcon path={ICONS.team} className="icon field-icon" />
                    <span>گروه تخصصی</span>
                  </>
                }
                hint={`ارجاع محدود به ${currentTeamName} است.`}
              >
                <input value={currentTeamName} readOnly />
              </Field>
            )}

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.user} className="icon field-icon" />
                  <span>کارشناس مسئول</span>
                </>
              }
              hint={
                isRestricted
                  ? 'یک عضو فعال از گروه خود را انتخاب کنید.'
                  : teamId
                  ? 'اعضای گروه انتخاب‌شده؛ برای ارجاع به کل گروه خالی بگذارید.'
                  : 'گروه یا کارشناس را انتخاب کنید.'
              }
            >
              <select value={userId} onChange={(event) => setUserId(event.target.value)}>
                <option value="">
                  {isRestricted
                    ? '— انتخاب کارشناس —'
                    : teamId
                    ? '— ارجاع به کل گروه —'
                    : '— انتخاب نشده —'}
                </option>
                {expertOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {fieldErrors.userId && <span className="field-error">{fieldErrors.userId}</span>}
              {teamId && teamMembers.length === 0 && !isRestricted ? (
                <span className="small muted">
                  این گروه هنوز عضوی ندارد؛ در صفحه «تیم‌ها» عضو اضافه کنید.
                </span>
              ) : null}
            </Field>
          </div>
          <label className="switch" style={{ marginTop: 12 }}>
            <input
              type="checkbox"
              checked={mandatoryAcceptance}
              onChange={(event) => setMandatoryAcceptance(event.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>
              پذیرش اجباری — مسئول ارجاع نمی‌تواند ارجاع را عودت یا رد کند
            </span>
          </label>
        </div>

        {/* Section: زمان‌بندی */}
        <div className="assign-section">
          <div className="assign-section-head">
            <span className="assign-section-icon">
              <SvgIcon path={ICONS.clock} className="icon" />
            </span>
            <span className="assign-section-title">زمان‌بندی</span>
          </div>
          <div className="assign-grid">
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>تاریخ سررسید</span>
                </>
              }
              hint="تاریخ پایانی انجام کار؛ الزامی."
            >
              <PersianDatePicker value={dueAt} onChange={setDueAt} required />
              {fieldErrors.dueAt && <span className="field-error">{fieldErrors.dueAt}</span>}
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>تاریخ حضور درخواست‌دهنده</span>
                </>
              }
              hint="اختیاری؛ اگر خالی بماند سرگروه یا کارشناس مسئول می‌تواند آن را ثبت کند."
            >
              <PersianDatePicker value={visitDate} onChange={setVisitDate} />
            </Field>
          </div>
        </div>

        {/* Section: فرصت و یادداشت */}
        <div className="assign-section">
          <div className="assign-section-head">
            <span className="assign-section-icon">
              <SvgIcon path={ICONS.bolt} className="icon" />
            </span>
            <span className="assign-section-title">فرصت و یادداشت</span>
          </div>
          <div className="assign-grid">
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.clock} className="icon field-icon" />
                  <span>نفرساعت تخمینی</span>
                </>
              }
              hint="زمان تخمینی برای انجام کار (ساعت)."
            >
              <input
                type="number"
                min="0.25"
                step="0.25"
                value={estimatedHours}
                onChange={(event) => setEstimatedHours(event.target.value)}
                placeholder="مثلاً ۴"
                required
              />
              {fieldErrors.estimatedHours && (
                <span className="field-error">{fieldErrors.estimatedHours}</span>
              )}
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.notes} className="icon field-icon" />
                  <span>توضیح ارجاع</span>
                </>
              }
              className="span-2"
              style={{ marginBottom: 0 }}
              hint="نکات تکمیلی برای مسئول ارجاع."
            >
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="نکات تکمیلی یا اولویت اجرایی…"
                rows={3}
              />
            </Field>
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: 4 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button
            type="submit"
            className="btn"
            disabled={isLoading || !dueAt || !estimatedHours}
          >
            <SvgIcon path={ICONS.check} />
            {isLoading ? 'در حال ثبت…' : 'ثبت ارجاع'}
          </button>
        </div>
      </form>
    </Modal>
  )
}


function StatusModal({ id, action, onClose }) {
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [changeStatus, { isLoading }] = useChangeRequestStatusMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await changeStatus({ id, targetStatus: action.target, reason: reason || null }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'تغییر وضعیت انجام نشد.')
    }
  }

  return (
    <Modal title={action.label} onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.bolt} />
            </span>
            <div>
              <h3>{action.label}</h3>
              <p className="small muted">
                {action.needsReason
                  ? 'ثبت دلیل برای این اقدام الزامی است'
                  : 'در صورت نیاز توضیح تکمیلی برای این تغییر وضعیت وارد کنید'}
              </p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>{action.needsReason ? 'دلیل (الزامی)' : 'توضیح (اختیاری)'}</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={action.needsReason ? 'دلیل اقدام را با دقت بنویسید…' : 'توضیح تکمیلی (اختیاری)…'}
              required={action.needsReason}
            />
          </Field>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <SvgIcon path={ICONS.close} />
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            <SvgIcon path={ICONS.check} />
            {isLoading ? 'در حال ثبت…' : 'ثبت'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ReturnToHigherModal({ id, onClose }) {
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [returnToHigher, { isLoading }] = useReturnRequestToHigherMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    const trimmed = reason.trim()
    if (!trimmed) {
      setMessage('ثبت توضیح برای عودت به رده بالاتر الزامی است.')
      return
    }
    try {
      await returnToHigher({ id, reason: trimmed }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'عودت درخواست انجام نشد.')
    }
  }

  return (
    <Modal title="عودت به رده بالاتر" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.info} />
            </span>
            <div>
              <h3>عودت درخواست/وظیفه</h3>
              <p className="small muted">
                درخواست به وضعیت «متوقف» برمی‌گردد و دلیل شما در سابقه ثبت می‌شود تا مدیر/رده بالاتر بتواند آن را به فرد دیگری ارجاع دهد.
              </p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>توضیح علت عودت (الزامی)</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="مثلاً: این درخواست مربوط به حوزه من نیست و باید به کارشناس شبکه ارجاع شود…"
              required
            />
          </Field>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <SvgIcon path={ICONS.close} />
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            <SvgIcon path={ICONS.check} />
            {isLoading ? 'در حال ثبت…' : 'ثبت عودت'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function WorkLogModal({ id, onClose }) {
  const today = new Date().toISOString().slice(0, 10)
  const todayIso = new Date(`${today}T00:00:00.000Z`).toISOString()
  const [form, setForm] = useState({
    workDate: todayIso,
    hoursSpent: '',
    description: '',
    completionPercentage: '',
  })
  const [message, setMessage] = useState('')
  const [createWorkLog, { isLoading }] = useCreateWorkLogMutation()

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await createWorkLog({
        serviceRequestId: id,
        workDate: form.workDate,
        hoursSpent: Number(form.hoursSpent),
        description: form.description,
        completionPercentage: form.completionPercentage === '' ? null : Number(form.completionPercentage),
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت گزارش عملکرد انجام نشد.')
    }
  }

  return (
    <Modal title="ثبت گزارش عملکرد" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section">
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.clock} />
            </span>
            <div>
              <h3>زمان و میزان کارکرد</h3>
              <p className="small muted">تاریخ انجام کار، ساعت مصرف‌شده و درصد پیشرفت اعلامی را وارد کنید</p>
            </div>
          </div>

          <div className="form-grid">
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>تاریخ کار</span>
                </>
              }
            >
              <PersianDatePicker
                value={form.workDate}
                onChange={(value) => update('workDate', value)}
                required
              />
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.clock} className="icon field-icon" />
                  <span>ساعت کارکرد</span>
                </>
              }
              hint="بیشتر از صفر و حداکثر ۲۴ ساعت"
            >
              <input
                type="number"
                min="0.25"
                max="24"
                step="0.25"
                value={form.hoursSpent}
                onChange={(event) => update('hoursSpent', event.target.value)}
                placeholder="مثلاً ۲.۵"
                required
              />
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.progress} className="icon field-icon" />
                  <span>درصد پیشرفت درخواست (اختیاری)</span>
                </>
              }
              hint="پس از تأیید مدیر، درصد تکمیل درخواست را تعیین می‌کند."
              className="span-2"
            >
              <ProgressSlider
                name="completionPercentage"
                value={form.completionPercentage}
                onChange={(value) => update('completionPercentage', value)}
                disabled={isLoading}
              />
            </Field>
          </div>
        </div>

        <div className="form-section" style={{ marginBottom: 0 }}>
          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>شرح فعالیت</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              placeholder="شرح دقیق اقدامات انجام‌شده در این بازه زمانی را بنویسید…"
              required
            />
          </Field>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <SvgIcon path={ICONS.close} />
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            <SvgIcon path={ICONS.plus} />
            {isLoading ? 'در حال ثبت…' : 'ثبت گزارش'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ReviewWorkLogModal({ entry, onClose }) {
  const { log, mode } = entry
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [approveWorkLog, approveState] = useApproveWorkLogMutation()
  const [rejectWorkLog, rejectState] = useRejectWorkLogMutation()
  const isLoading = approveState.isLoading || rejectState.isLoading

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      if (mode === 'approve') {
        await approveWorkLog(log.id).unwrap()
      } else {
        await rejectWorkLog({ id: log.id, reason }).unwrap()
      }
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'بررسی گزارش عملکرد انجام نشد.')
    }
  }

  return (
    <Modal title={mode === 'approve' ? 'تأیید گزارش عملکرد' : 'رد گزارش عملکرد'} onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={mode === 'approve' ? ICONS.checkCircle : ICONS.cancel} />
            </span>
            <div>
              <h3>
                {log.userFullName} — {formatHours(log.hoursSpent)}
              </h3>
              <p className="small muted">
                {mode === 'approve'
                  ? 'با تأیید این گزارش، ساعت کارکرد در پیشرفت تأییدشده درخواست محاسبه می‌شود.'
                  : 'دلیل رد باید برای کارشناس قابل مشاهده و پیگیری باشد.'}
              </p>
            </div>
          </div>

          {mode === 'reject' ? (
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.notes} className="icon field-icon" />
                  <span>دلیل رد (الزامی)</span>
                </>
              }
              style={{ marginBottom: 0 }}
            >
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="دلیل رد گزارش را بنویسید…"
                required
              />
            </Field>
          ) : (
            <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
              {log.description}
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <SvgIcon path={ICONS.close} />
            انصراف
          </button>
          <button type="submit" className={`btn${mode === 'reject' ? ' btn-danger' : ''}`} disabled={isLoading}>
            <SvgIcon path={mode === 'approve' ? ICONS.check : ICONS.close} />
            {isLoading ? 'در حال ثبت…' : mode === 'approve' ? 'تأیید' : 'رد گزارش'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
