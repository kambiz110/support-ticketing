import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import {
  useAssignTaskMutation,
  useChangeTaskStatusMutation,
  useCreateWorkLogMutation,
  useGetTaskQuery,
  useGetUsersQuery,
  useGetWorkLogsQuery,
  useRemoveTaskAssignmentMutation,
  useResumeTaskMutation,
  useReturnTaskToHigherMutation,
  useSetTaskProgressMutation,
} from '../../app/api'
import { selectRoles } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Field, Modal, Spinner } from '../../components/ui'
import PersianDatePicker from '../../components/PersianDatePicker'
import ProgressSlider from '../../components/ProgressSlider'
import { RESPONSIBILITY_TYPE, TASK_HISTORY_ACTION, TASK_STATUS, WORKLOG_STATUS } from '../../lib/statusMaps'
import { formatDate, formatHours, formatPercent } from '../../lib/format'
import { describeApiError } from '../../lib/apiError'

const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']

const NEXT_STATUS = [
  { value: 3, label: 'پذیرش وظیفه' },
  { value: 4, label: 'شروع کار' },
  { value: 5, label: 'مسدود شد' },
  { value: 7, label: 'تکمیل شد' },
  { value: 8, label: 'تأیید نهایی' },
  { value: 9, label: 'لغو وظیفه' },
]

function SvgIcon({ path, className = 'icon' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={path} />
    </svg>
  )
}

const ICONS = {
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  calendar:
    'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z',
  clock:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  team:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  info:
    'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
  bolt: 'M7 2v11h3v9l7-12h-4l4-8z',
  progress:
    'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z',
  notes:
    'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  history:
    'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const roles = useSelector(selectRoles)
  const myId = useSelector((state) => state.auth.user?.id)
  // SystemAdministrator, ITManager and ITSupervisor may manage and approve every task.
  const isApprover = roles.some((role) => SUPERVISORS.includes(role))
  const canManage = isApprover

  const { data, isLoading, error } = useGetTaskQuery(id)
  const logs = useGetWorkLogsQuery({ workTaskId: id, pageSize: 50 })
  const [changeStatus, statusState] = useChangeTaskStatusMutation()
  const [progressOpen, setProgressOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [resumeOpen, setResumeOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [actionError, setActionError] = useState('')

  const applyStatus = async (targetStatus) => {
    setActionError('')
    try {
      await changeStatus({ id, targetStatus }).unwrap()
    } catch (err) {
      setActionError(describeApiError(err, 'تغییر وضعیت انجام نشد.'))
    }
  }

  if (isLoading) return <Spinner />
  if (error) return <ErrorAlert error={error} />
  if (!data) return null

  const activeAssignees = data.assignments?.filter((assignment) => assignment.isActive) ?? []
  const completionValue = Math.max(0, Math.min(100, Number(data.completionPercentage ?? 0)))
  // A shared task can have several assignees: each one acts and reports only for themselves,
  // while supervisors and managers see the full breakdown and approve every report.
  const isAssignee = (data.assignments ?? []).some((a) => a.isActive && a.userId === myId)
  const canWork = isApprover || isAssignee
  const assigneeProgress = data.assigneeProgress ?? []
  const isOnHold = data.status === 6
  const isFinal = [7, 8, 9].includes(data.status)
  const canAct = canWork && !isOnHold && !isFinal
  const returnInfo = data.returnInfo
  const history = data.history ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <Link to="/tasks" className="chip chip-muted" style={{ textDecoration: 'none' }}>
              <SvgIcon path={ICONS.back} />
              <span>بازگشت به وظایف</span>
            </Link>
            <span className="chip chip-primary">{data.taskNumber}</span>
          </div>

          <h1>{data.title}</h1>

          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <span className="chip chip-tertiary">
              <SvgIcon path={ICONS.team} />
              <span>{data.teamName || 'بدون گروه تخصصی'}</span>
            </span>
            <span className="chip chip-muted">
              <span>ایجاد توسط: {data.createdByName}</span>
            </span>
            {data.relatedRequestNumber ? (
              <span className="chip chip-primary">
                <span>درخواست: {data.relatedRequestNumber}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="row">
          <Badge map={TASK_STATUS} value={data.status} />
          {canAct ? (
            <button type="button" className="btn btn-soft" onClick={() => setLogOpen(true)}>
              <SvgIcon path={ICONS.plus} />
              ثبت گزارش کارکرد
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
          <div className="stat-note">برآورد اولیه انجام وظیفه</div>
        </div>

        <div className="stat">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label">نفرساعت تأییدشده</span>
            <SvgIcon path={ICONS.check} className="icon field-icon" />
          </div>
          <div className="stat-value">{formatHours(data.effortConsumedHours)}</div>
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
            <span style={{ width: `${completionValue}%` }} />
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
              <h2>مشخصات وظیفه</h2>
            </div>
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                <span>تاریخ شروع</span>
              </span>
              <span className="detail-value">{formatDate(data.startDate)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                <span>مهلت پایان</span>
              </span>
              <span className="detail-value">{formatDate(data.dueDate)}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.team} className="icon field-icon" />
                <span>مسئولان فعال</span>
              </span>
              <div className="detail-value">
                {activeAssignees.length ? (
                  <div className="row" style={{ gap: 6, marginTop: 4 }}>
                    {activeAssignees.map((assignment) => (
                      <span className="chip chip-muted" key={assignment.userId ?? assignment.userFullName}>
                        {assignment.userFullName}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="muted">—</span>
                )}
              </div>
            </div>

            <div className="detail-item">
              <span className="detail-label">
                <SvgIcon path={ICONS.clock} className="icon field-icon" />
                <span>وضعیت مهلت</span>
              </span>
              <div className="detail-value" style={{ marginTop: 4 }}>
                {data.isOverdue ? (
                  <span className="badge badge-danger">عقب‌افتاده</span>
                ) : (
                  <span className="badge badge-success">در محدوده زمان</span>
                )}
              </div>
            </div>
          </div>

          {data.description ? (
            <div
              style={{
                marginTop: 18,
                paddingTop: 14,
                borderTop: '1px solid var(--outline-variant)',
              }}
            >
              <div className="detail-label" style={{ marginBottom: 6 }}>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>شرح و جزئیات وظیفه</span>
              </div>
              <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
                {data.description}
              </p>
            </div>
          ) : null}
        </Card>

        <Card>
          <div className="card-head">
            <div className="row" style={{ gap: 8 }}>
              <span className="form-section-icon">
                <SvgIcon path={ICONS.bolt} />
              </span>
              <h2>اقدامات و تغییر وضعیت</h2>
            </div>
          </div>

          {actionError ? (
            <div className="alert alert-error" style={{ marginBottom: 12 }}>
              {actionError}
            </div>
          ) : null}

          {isOnHold ? (
            <>
              <div className="alert alert-warning">
                <SvgIcon path={ICONS.info} className="icon" />
                <div className="small">
                  <strong>این وظیفه به رده بالاتر عودت داده شده و در انتظار بررسی است.</strong>
                  {returnInfo ? (
                    <>
                      <div style={{ marginTop: 6 }}>
                        عودت‌دهنده: {returnInfo.performedByName || '—'} • تاریخ:{' '}
                        {formatDate(returnInfo.createdAt)}
                      </div>
                      <div style={{ marginTop: 4 }}>دلیل عودت: {returnInfo.note || '—'}</div>
                    </>
                  ) : (
                    <div style={{ marginTop: 6 }}>
                      این وظیفه پیش از فعال شدن سوابق گردش کار متوقف شده است؛ برای ادامه آن را به جریان کار بازگردانید یا لغو کنید.
                    </div>
                  )}
                </div>
              </div>

              {isApprover ? (
                <>
                  <div className="row" style={{ gap: 8, marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => setResumeOpen(true)}
                    >
                      <SvgIcon path={ICONS.check} />
                      بازگشت به جریان کار
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={statusState.isLoading}
                      onClick={() => applyStatus(9)}
                    >
                      <SvgIcon path={ICONS.close} />
                      لغو وظیفه
                    </button>
                  </div>

                  <div className="alert alert-info" style={{ marginTop: 12 }}>
                    <SvgIcon path={ICONS.info} className="icon" />
                    <span className="small">
                      تا زمان تصمیم شما این وظیفه برای همهٔ مسئولان متوقف است و امکان ثبت گزارش یا تغییر وضعیت ندارند. در صورت نیاز، مسئولان را در بخش «مدیریت مسئولان» تغییر دهید و سپس وظیفه را به جریان کار بازگردانید.
                    </span>
                  </div>
                </>
              ) : (
                <p className="small muted" style={{ marginTop: 12 }}>
                  این وظیفه در انتظار تصمیم سرپرست یا رئیس اداره است؛ ثبت گزارش کارکرد و تغییر وضعیت تا بازگشت آن به جریان کار ممکن نیست.
                </p>
              )}
            </>
          ) : canWork ? (
            isFinal ? (
              <p className="small muted">
                این وظیفه در وضعیت نهایی قرار دارد و اقدام جدیدی روی آن ممکن نیست.
              </p>
            ) : (
              <>
                <div className="row" style={{ gap: 8 }}>
                  {NEXT_STATUS.filter((item) => canManage || ![8, 9].includes(item.value)).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={statusState.isLoading}
                      onClick={() => applyStatus(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    marginTop: 16,
                    paddingTop: 14,
                    borderTop: '1px solid var(--outline-variant)',
                  }}
                >
                  {isApprover ? (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => setProgressOpen(true)}
                    >
                      <SvgIcon path={ICONS.progress} />
                      ثبت درصد پیشرفت
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ width: '100%', marginTop: isApprover ? 8 : 0 }}
                    onClick={() => setReturnOpen(true)}
                  >
                    <SvgIcon path={ICONS.close} />
                    عودت به رده بالاتر
                  </button>

                  <div className="alert alert-info" style={{ marginTop: 12 }}>
                    <SvgIcon path={ICONS.info} className="icon" />
                    <span className="small">
                      {isApprover
                        ? 'درصد تکمیل وظیفه از میانگین آخرین درصد تأییدشدهٔ مسئولان محاسبه می‌شود و با ثبت مستقیم نیز قابل تعیین است.'
                        : 'شما مسئول این وظیفه هستید. پیشرفت خود را با «ثبت گزارش کارکرد» اعلام کنید؛ پس از تأیید سرپرست یا رئیس اداره در درصد تکمیل وظیفه لحاظ می‌شود.'}
                    </span>
                  </div>
                </div>
              </>
            )
          ) : (
            <p className="small muted">
              شما مسئول این وظیفه نیستید؛ امکان ثبت اقدام برای شما فعال نیست.
            </p>
          )}
        </Card>
      </div>

      {isOnHold && isApprover ? <AssigneeManagerCard task={data} /> : null}

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon">
              <SvgIcon path={ICONS.team} />
            </span>
            <h2>مسئولان و سهم هر نفر</h2>
          </div>
          {assigneeProgress.length ? (
            <span className="chip chip-muted">{assigneeProgress.length} مسئول</span>
          ) : null}
        </div>

        {assigneeProgress.length === 0 ? (
          <div className="empty">هنوز مسئولی برای این وظیفه ثبت نشده است.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>مسئول</th>
                  <th>نوع مسئولیت</th>
                  <th>نفرساعت تأییدشده</th>
                  <th>در انتظار تأیید</th>
                  <th>آخرین درصد اعلامی</th>
                  <th>تعداد گزارش</th>
                </tr>
              </thead>
              <tbody>
                {assigneeProgress.map((item) => (
                  <tr key={item.userId}>
                    <td>
                      <div className="user-cell">
                        <span className="avatar avatar-sm" aria-hidden="true">
                          {item.userFullName?.charAt(0) ?? '؟'}
                        </span>
                        <span className="user-cell-name">{item.userFullName || '—'}</span>
                        {item.userId === myId ? (
                          <span className="badge badge-info">شما</span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <Badge map={RESPONSIBILITY_TYPE} value={item.responsibilityType} />
                    </td>
                    <td>{formatHours(item.approvedHours)}</td>
                    <td>{formatHours(item.pendingHours)}</td>
                    <td>
                      {item.latestCompletionPercentage === null || item.latestCompletionPercentage === undefined
                        ? '—'
                        : formatPercent(item.latestCompletionPercentage)}
                    </td>
                    <td>{item.logCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted" style={{ marginTop: 10 }}>
              هر مسئول فقط گزارش‌های کارکرد خودش را می‌بیند؛ سرپرست گروه، رئیس اداره و مدیر سامانه همهٔ گزارش‌ها را می‌بینند و تأیید می‌کنند.
            </p>
          </div>
        )}
      </Card>

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon">
              <SvgIcon path={ICONS.history} />
            </span>
            <h2>تاریخچه گردش وظیفه</h2>
          </div>
          {history.length ? <span className="chip chip-muted">{history.length} رویداد</span> : null}
        </div>
        {history.length === 0 ? (
          <div className="empty">هنوز رویدادی برای این وظیفه ثبت نشده است.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>تاریخ</th>
                  <th>اقدام</th>
                  <th>تغییر وضعیت</th>
                  <th>انجام‌دهنده</th>
                  <th>توضیح</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <Badge map={TASK_HISTORY_ACTION} value={item.action} />
                    </td>
                    <td>
                      {item.fromStatus && item.toStatus && item.fromStatus !== item.toStatus
                        ? `${statusText(item.fromStatus)} ← ${statusText(item.toStatus)}`
                        : item.toStatus
                          ? statusText(item.toStatus)
                          : '—'}
                    </td>
                    <td>{item.performedByName || '—'}</td>
                    <td className="wrap">{item.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon">
              <SvgIcon path={ICONS.history} />
            </span>
            <h2>گزارش‌های کارکرد</h2>
          </div>
          {logs.data?.items?.length ? (
            <span className="chip chip-muted">{logs.data.items.length} گزارش</span>
          ) : null}
        </div>
        <p className="small muted" style={{ marginBottom: 10 }}>
          {isApprover
            ? 'همهٔ گزارش‌های ثبت‌شدهٔ مسئولان این وظیفه نمایش داده می‌شود.'
            : 'شما فقط گزارش‌های خودتان را می‌بینید؛ سرپرست گروه و رئیس اداره همهٔ گزارش‌ها را می‌بینند.'}
        </p>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">گزارش کارکردی ثبت نشده است.</div>
        )}
      </Card>

      {progressOpen ? <ProgressModal id={id} initialValue={completionValue} onClose={() => setProgressOpen(false)} /> : null}
      {returnOpen ? <ReturnTaskModal id={id} onClose={() => setReturnOpen(false)} /> : null}
      {resumeOpen ? <ResumeTaskModal id={id} onClose={() => setResumeOpen(false)} /> : null}
      {logOpen ? <WorkLogModal id={id} onClose={() => setLogOpen(false)} /> : null}
    </>
  )
}

function statusText(value) {
  return TASK_STATUS[value]?.label ?? String(value)
}

function ReturnTaskModal({ id, onClose }) {
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [returnTask, { isLoading }] = useReturnTaskToHigherMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    const trimmed = reason.trim()
    if (!trimmed) {
      setMessage('ثبت توضیح برای عودت به رده بالاتر الزامی است.')
      return
    }
    try {
      await returnTask({ id, reason: trimmed }).unwrap()
      onClose()
    } catch (err) {
      setMessage(describeApiError(err, 'عودت وظیفه انجام نشد.'))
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
              <h3>عودت وظیفه</h3>
              <p className="small muted">
                وظیفه برای همهٔ مسئولان متوقف می‌شود و علت عودت برای سرپرست یا رئیس اداره ثبت می‌گردد تا تصمیم بگیرد آن را به جریان کار بازگرداند، مسئولان را تغییر دهد یا لغو کند.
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
              placeholder="علت عودت را بنویسید…"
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

function ResumeTaskModal({ id, onClose }) {
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [resumeTask, { isLoading }] = useResumeTaskMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await resumeTask({ id, note: note.trim() }).unwrap()
      onClose()
    } catch (err) {
      setMessage(describeApiError(err, 'بازگشت وظیفه به جریان کار انجام نشد.'))
    }
  }

  return (
    <Modal title="بازگشت به جریان کار" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.check} />
            </span>
            <div>
              <h3>بازگرداندن وظیفه به جریان کار</h3>
              <p className="small muted">
                وظیفه از وضعیت «عودت به رده بالاتر» خارج می‌شود و مسئولان فعال می‌توانند دوباره گزارش کارکرد ثبت کنند. درصد پیشرفت و گزارش‌های پیشین حفظ می‌شود.
              </p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>توضیح برای مسئولان (اختیاری)</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="مثلاً: مشکل رفع شد؛ ادامه کار را از سر بگیرید…"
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
            {isLoading ? 'در حال ثبت…' : 'بازگشت به جریان کار'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function AssigneeManagerCard({ task }) {
  const [selectedUserId, setSelectedUserId] = useState('')
  const [message, setMessage] = useState('')
  const users = useGetUsersQuery({ pageSize: 100, isActive: true })
  const [assignTask, assignState] = useAssignTaskMutation()
  const [removeAssignment, removeState] = useRemoveTaskAssignmentMutation()

  const activeAssignments = (task.assignments ?? []).filter((assignment) => assignment.isActive)
  const activeUserIds = new Set(activeAssignments.map((assignment) => assignment.userId))
  const candidates = (users.data?.items ?? []).filter((user) => !activeUserIds.has(user.id))

  const addAssignee = async () => {
    setMessage('')
    if (!selectedUserId) {
      setMessage('ابتدا یک کاربر را انتخاب کنید.')
      return
    }
    try {
      await assignTask({ id: task.id, userIds: [selectedUserId], responsibilityType: 1 }).unwrap()
      setSelectedUserId('')
    } catch (err) {
      setMessage(describeApiError(err, 'افزودن مسئول انجام نشد.'))
    }
  }

  const removeAssignee = async (assignment) => {
    setMessage('')
    try {
      await removeAssignment({ id: task.id, assignmentId: assignment.id }).unwrap()
    } catch (err) {
      setMessage(describeApiError(err, 'حذف مسئول انجام نشد.'))
    }
  }

  const busy = assignState.isLoading || removeState.isLoading

  return (
    <Card>
      <div className="card-head">
        <div className="row" style={{ gap: 8 }}>
          <span className="form-section-icon">
            <SvgIcon path={ICONS.team} />
          </span>
          <h2>مدیریت مسئولان پس از عودت</h2>
        </div>
        <span className="chip chip-muted">{activeAssignments.length} مسئول فعال</span>
      </div>

      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 12 }}>
          {message}
        </div>
      ) : null}

      {activeAssignments.length === 0 ? (
        <p className="small muted" style={{ marginBottom: 12 }}>
          هیچ مسئول فعالی وجود ندارد. پیش از بازگشت به جریان کار، حداقل یک مسئول اضافه کنید.
        </p>
      ) : (
        <div className="row" style={{ gap: 8, marginBottom: 14 }}>
          {activeAssignments.map((assignment) => (
            <span className="chip chip-muted" key={assignment.id}>
              <span>{assignment.userFullName}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '2px 6px', minHeight: 0 }}
                disabled={busy}
                onClick={() => removeAssignee(assignment)}
                title="حذف مسئول"
              >
                <SvgIcon path={ICONS.close} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="row" style={{ gap: 8 }}>
        <select
          aria-label="انتخاب مسئول جدید"
          value={selectedUserId}
          onChange={(event) => setSelectedUserId(event.target.value)}
          style={{ flex: 1 }}
          disabled={busy}
        >
          <option value="">انتخاب کاربر برای افزودن…</option>
          {candidates.map((user) => (
            <option key={user.id} value={user.id}>
              {user.fullName}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={addAssignee}>
          <SvgIcon path={ICONS.plus} />
          افزودن مسئول
        </button>
      </div>

      <p className="small muted" style={{ marginTop: 10 }}>
        تغییر مسئولان روی درصد و گزارش‌های ثبت‌شده اثر ندارد. پس از اتمام تغییرات، وظیفه را به جریان کار بازگردانید.
      </p>
    </Card>
  )
}

function ProgressModal({ id, initialValue = 50, onClose }) {
  const [percentage, setPercentage] = useState(initialValue)
  const [message, setMessage] = useState('')
  const [setProgress, { isLoading }] = useSetTaskProgressMutation()

  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0))

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await setProgress({ id, percentage: clamped }).unwrap()
      onClose()
    } catch (err) {
      setMessage(describeApiError(err, 'ثبت پیشرفت انجام نشد.'))
    }
  }

  return (
    <Modal title="ثبت درصد پیشرفت" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.progress} />
            </span>
            <div>
              <h3>به‌روزرسانی درصد تکمیل</h3>
              <p className="small muted">میزان پیشرفت واقعی وظیفه را بین ۰ تا ۱۰۰ درصد مشخص کنید</p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.bolt} className="icon field-icon" />
                <span>درصد تکمیل (۰ تا ۱۰۰)</span>
              </>
            }
          >
            <div className="row" style={{ gap: 14 }}>
              <input
                type="range"
                min="0"
                max="100"
                value={clamped}
                onChange={(event) => setPercentage(event.target.value)}
                style={{ flex: 1, minHeight: 36, padding: 0, accentColor: 'var(--primary)' }}
              />
              <input
                type="number"
                min="0"
                max="100"
                value={percentage}
                onChange={(event) => setPercentage(event.target.value)}
                style={{ width: 96, textAlign: 'center', fontWeight: 600 }}
              />
            </div>
          </Field>

          <div className="progress" aria-hidden="true">
            <span style={{ width: `${clamped}%` }} />
          </div>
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
        workTaskId: id,
        workDate: form.workDate,
        hoursSpent: Number(form.hoursSpent),
        description: form.description,
        completionPercentage: form.completionPercentage === '' ? null : Number(form.completionPercentage),
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(describeApiError(err, 'ثبت گزارش کارکرد انجام نشد.'))
    }
  }

  return (
    <Modal title="ثبت گزارش کارکرد" onClose={onClose}>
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
                  <span>درصد پیشرفت وظیفه (اختیاری)</span>
                </>
              }
              hint="پس از تأیید مدیر، درصد تکمیل وظیفه را تعیین می‌کند."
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