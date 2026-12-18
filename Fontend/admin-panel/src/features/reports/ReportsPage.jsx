import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import {
  useGetRequestStatsQuery,
  useGetTaskEffortReportQuery,
  useGetReportUsersQuery,
  useGetRequestQuery,
  useGetTaskQuery,
  useGetWorkLogsQuery,
} from '../../app/api'
import { Card, ErrorAlert, Empty, InfoAlert, Modal, Spinner, Stat } from '../../components/ui'
import { Icon } from '../../components/icons'
import PersianDatePicker from '../../components/PersianDatePicker'
import { formatDate, formatDateTime, formatNumber, formatPercent } from '../../lib/format'
import { selectHasRole } from '../auth/authSlice'
import { HISTORY_ACTION, REQUEST_STATUS, TASK_STATUS } from '../../lib/statusMaps'

// Mirrors AppRoles.ReportRoles on the API. Row-level scope (all / group / self) is enforced on
// the server; the UI only explains the active scope so a user never sees a raw 403.
const REPORT_ROLES = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert']
const MANAGER_ROLES = ['SystemAdministrator', 'ITManager']

// The statistics endpoints serialize enum values by name (e.g. "InProgress").
const REQUEST_STATUS_NAME_TO_LABEL = {
  Submitted: REQUEST_STATUS[1].label,
  UnderReview: REQUEST_STATUS[2].label,
  NeedInformation: REQUEST_STATUS[3].label,
  Approved: REQUEST_STATUS[4].label,
  Assigned: REQUEST_STATUS[5].label,
  InProgress: REQUEST_STATUS[6].label,
  OnHold: REQUEST_STATUS[7].label,
  Resolved: REQUEST_STATUS[8].label,
  Rejected: REQUEST_STATUS[9].label,
  Closed: REQUEST_STATUS[10].label,
  Reopened: REQUEST_STATUS[11].label,
}

const TASK_STATUS_OPTIONS = Object.entries(TASK_STATUS).filter(([value]) => value !== '9')

const EMPTY_LIST = []

const TASK_STATUS_NAME_TO_LABEL = {
  Draft: TASK_STATUS[1].label,
  Assigned: TASK_STATUS[2].label,
  Accepted: TASK_STATUS[3].label,
  InProgress: TASK_STATUS[4].label,
  Blocked: TASK_STATUS[5].label,
  OnHold: TASK_STATUS[6].label,
  Completed: TASK_STATUS[7].label,
  Verified: TASK_STATUS[8].label,
  Cancelled: TASK_STATUS[9].label,
}

function requestStatusLabel(key) {
  return REQUEST_STATUS_NAME_TO_LABEL[key] ?? REQUEST_STATUS[Number(key)]?.label ?? key
}

function taskStatusLabel(status) {
  return TASK_STATUS_NAME_TO_LABEL[status] ?? status
}

export default function ReportsPage() {
  const roles = useSelector((state) => state.auth.user?.roles ?? [])
  const canView = useSelector((state) => selectHasRole(state, REPORT_ROLES))
  const canSeeAllUsers = roles.some((role) => MANAGER_ROLES.includes(role))
  const isSupervisor = roles.includes('ITSupervisor')
  const canSeeEffort = canView
  const scopeNote = !canView
    ? null
    : canSeeAllUsers
      ? null
      : isSupervisor
        ? 'محدوده گزارش شما: وظایف و عملکرد خودتان و اعضای گروه‌تان.'
        : 'محدوده گزارش شما: وظایف و عملکرد خودتان.'

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [userFilter, setUserFilter] = useState('')
  const [taskStatusFilter, setTaskStatusFilter] = useState('')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [historyTarget, setHistoryTarget] = useState(null)

  const requestParams = useMemo(() => {
    const params = {}
    if (fromDate) params.fromDate = fromDate
    if (toDate) params.toDate = toDate
    if (statusFilter) params.status = statusFilter
    if (userFilter) params.userId = userFilter
    return params
  }, [fromDate, toDate, statusFilter, userFilter])

  const effortParams = useMemo(() => {
    const params = {}
    if (fromDate) params.fromDate = fromDate
    if (toDate) params.toDate = toDate
    if (userFilter) params.userId = userFilter
    if (taskStatusFilter) params.status = taskStatusFilter
    return params
  }, [fromDate, toDate, userFilter, taskStatusFilter])

  const hasRequestFilters = Boolean(fromDate || toDate || statusFilter || userFilter)
  const hasFilters = hasRequestFilters || Boolean(taskStatusFilter)

  // Both endpoints reject a reversed range with a 400. Checking it here keeps the page from firing
  // two doomed requests and showing the same error twice; the server-side rule stays authoritative.
  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate)

  const statsQuery = useGetRequestStatsQuery(requestParams, { skip: !canView || dateRangeInvalid })
  const effortQuery = useGetTaskEffortReportQuery(effortParams, {
    skip: !canSeeEffort || dateRangeInvalid,
  })
  const usersQuery = useGetReportUsersQuery(undefined, { skip: !canView })

  const stats = statsQuery.data
  const effort = effortQuery.data ?? EMPTY_LIST
  const userOptions = usersQuery.data ?? []

  // The report endpoints are authoritative for both scope and filters; no list-endpoint fallback is
  // used so an out-of-scope row can never leak into the management report.
  const requestRows = stats?.dueRequests ?? EMPTY_LIST
  const taskRows = effort

  const clearFilters = () => {
    setFromDate('')
    setToDate('')
    setStatusFilter('')
    setUserFilter('')
    setTaskStatusFilter('')
  }

  // The effort endpoint applies the filters itself; re-checking the status here keeps the filter
  // visible even when an older API ignores query parameters it does not know.
  const visibleEffort = useMemo(() => {
    const statusLabel = taskStatusFilter ? TASK_STATUS[taskStatusFilter]?.label : ''
    return taskRows.filter((row) => {
      if (statusLabel && taskStatusLabel(row.status) !== statusLabel) return false
      return !overdueOnly || row.isOverdue
    })
  }, [taskRows, taskStatusFilter, overdueOnly])

  const effortTotals = useMemo(
    () =>
      visibleEffort.reduce(
        (acc, row) => ({
          estimated: acc.estimated + Number(row.estimatedHours ?? 0),
          approved: acc.approved + Number(row.approvedHours ?? 0),
        }),
        { estimated: 0, approved: 0 },
      ),
    [visibleEffort],
  )

  if (!canView) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>گزارش‌های مدیریتی</h1>
            <p className="subtitle">این صفحه برای نقش‌های کارشناسان و مدیران فناوری اطلاعات در دسترس است.</p>
          </div>
        </div>
        <InfoAlert>
          نقش حساب کاربری شما اجازه مشاهده گزارش‌های مدیریتی را ندارد. در صورت نیاز با مدیر سامانه تماس بگیرید.
        </InfoAlert>
      </>
    )
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>گزارش‌های مدیریتی</h1>
          <p className="subtitle">
            آمار درخواست‌ها و انحراف نفرساعت وظایف؛ نتایج بر اساس نقش و دسترسی شما نمایش داده می‌شود.
          </p>
        </div>
      </div>

      {scopeNote ? <InfoAlert>{scopeNote}</InfoAlert> : null}

      <Card>
        <div className="grid grid-4" style={{ alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="report-from">از تاریخ</label>
            <PersianDatePicker
              id="report-from"
              value={fromDate}
              onChange={setFromDate}
              placeholder="انتخاب تاریخ شروع"
            />
          </div>

          <div className="field">
            <label htmlFor="report-to">تا تاریخ</label>
            <PersianDatePicker
              id="report-to"
              value={toDate}
              onChange={setToDate}
              placeholder="انتخاب تاریخ پایان"
            />
          </div>

          <div className="field">
            <label htmlFor="report-status">وضعیت درخواست</label>
            <select
              id="report-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">همه وضعیت‌ها</option>
              {Object.entries(REQUEST_STATUS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-user">کاربر</label>
            <select
              id="report-user"
              value={userFilter}
              onChange={(event) => setUserFilter(event.target.value)}
              disabled={usersQuery.isLoading || (!canSeeAllUsers && !isSupervisor)}
            >
              <option value="">
                {canSeeAllUsers ? 'همه کاربران' : isSupervisor ? 'خودم و گروه من' : 'خودم'}
              </option>
              {userOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                  {option.userName ? ` (${option.userName})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button type="button" className="btn btn-ghost" onClick={clearFilters} disabled={!hasFilters}>
            پاک‌سازی فیلترها
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => statsQuery.refetch()} disabled={statsQuery.isFetching}>
            {statsQuery.isFetching ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی گزارش'}
          </button>
          <span className="small muted">
            فیلتر تاریخ بر اساس تاریخ ثبت درخواست و تاریخ ایجاد وظیفه اعمال می‌شود.
          </span>
        </div>

        {dateRangeInvalid ? (
          <ErrorAlert error={{ data: { detail: 'تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.' } }} />
        ) : null}
      </Card>

      <Card title="شاخص‌های کلی درخواست‌ها">
        <ErrorAlert error={statsQuery.error} />
        {statsQuery.isLoading ? (
          <Spinner />
        ) : stats ? (
          <div className="grid grid-4">
            <Stat label="کل درخواست‌ها" value={formatNumber(stats.totalCount)} />
            <Stat label="باز" value={formatNumber(stats.openCount)} />
            <Stat label="بسته‌شده" value={formatNumber(stats.closedCount)} />
            <Stat
              label="درخواست عقب افتاده"
              value={formatNumber(stats.overdueCount)}
              note="درخواست‌های بازی که مهلت آن‌ها تمام شده است"
            />
          </div>
        ) : (
          <Empty />
        )}
      </Card>

      <Card
        title={hasRequestFilters ? 'سررسید درخواستها و مهلت وظایف' : 'آخرین ۱۰ درخواست و مهلت وظایف'}
        action={
          <label className="switch">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(event) => setOverdueOnly(event.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>فقط عقب افتاده</span>
          </label>
        }
      >
        <InfoAlert>
          درخواستها در جدول نمایش داده میشوند: در حالت بدون فیلتر ۱۰ درخواست آخر، و در صورت وجود فیلتر تمام درخواستهای دارای سررسید. درخواست بدون سررسید با «بدون سررسید» مشخص میشود. با کلیک بر شماره، سوابق اقدام در پنجرهای مشاهده میشود.
        </InfoAlert>

        <div className="deadline-summary">
          <div className="deadline-summary-item deadline-danger">
            <span>درخواست عقب افتاده</span>
            <strong>{formatNumber(stats?.overdueCount ?? 0)}</strong>
          </div>
          <div className="deadline-summary-item deadline-danger">
            <span>وظیفه عقب افتاده</span>
            <strong>{formatNumber(taskRows.filter((row) => row.isOverdue).length)}</strong>
          </div>
          <div className="deadline-summary-item">
            <span>دارای سررسید در جدول</span>
            <strong>{formatNumber(requestRows.filter((row) => row.dueDate).length)}</strong>
          </div>
        </div>

        {statsQuery.isLoading ? (
          <Spinner />
        ) : requestRows.filter((row) => !overdueOnly || row.isOverdue).length === 0 ? (
          <Empty>
            {overdueOnly
              ? 'درخواست عقب افتادهای در محدوده فیلترها یافت نشد.'
              : 'درخواستی در محدوده فیلترها یافت نشد.'}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="data deadline-table">
              <thead>
                <tr>
                  <th>شماره درخواست</th>
                  <th>موضوع</th>
                  <th>مسئول</th>
                  <th>درخواستدهنده</th>
                  <th>مهلت انجام</th>
                  <th>وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {requestRows
                  .filter((row) => !overdueOnly || row.isOverdue)
                  .map((row) => (
                    <tr key={row.id} className={row.isOverdue ? 'row-overdue' : ''}>
                      <td>
                        <button
                          type="button"
                          className="link-btn deadline-link"
                          onClick={() => setHistoryTarget({ kind: 'request', id: row.id, number: row.requestNumber })}
                          title="مشاهده سوابق اقدام"
                        >
                          <Icon name="clock" size={15} />
                          {row.requestNumber}
                        </button>
                      </td>
                      <td className="wrap">{row.subject}</td>
                      <td>{row.assignedTo ?? '—'}</td>
                      <td>{row.requesterName ?? '—'}</td>
                      <td>
                        <span className={`deadline-chip ${row.isOverdue ? 'is-overdue' : ''}`}>
                          <Icon name={row.isOverdue ? 'alert' : 'clock'} size={14} />
                          {row.dueDate ? formatDate(row.dueDate) : 'بدون سررسید'}
                        </span>
                      </td>
                      <td>{requestStatusLabel(row.status)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-4">
        <Card title="بر اساس واحد سازمانی">
          <CountTable rows={stats?.byUnit ?? []} />
        </Card>
        <Card title="بر اساس دسته خدمت">
          <CountTable rows={stats?.byCategory ?? []} />
        </Card>
        <Card title="بر اساس وضعیت">
          <CountTable rows={stats?.byStatus ?? []} labelFor={requestStatusLabel} />
        </Card>
        <Card title="بر اساس درخواست‌دهنده">
          <CountTable rows={stats?.byRequester ?? []} />
        </Card>
      </div>

      <Card title="انحراف نفرساعت وظایف">
        {!canSeeEffort ? (
          <InfoAlert>
            گزارش انحراف نفرساعت وظایف برای مدیر سامانه، رئیس اداره، سرپرست گروه و کارشناس (در محدوده دسترسی خود) قابل مشاهده است.
          </InfoAlert>
        ) : (
          <>
            <div className="toolbar">
              <div className="row" style={{ gap: 8 }}>
                <label htmlFor="report-task-status" className="small muted">
                  وضعیت وظیفه
                </label>
                <select
                  id="report-task-status"
                  value={taskStatusFilter}
                  onChange={(event) => setTaskStatusFilter(event.target.value)}
                >
                  <option value="">همه وضعیت‌ها</option>
                  {TASK_STATUS_OPTIONS.map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>
              <span className="small muted">{formatNumber(visibleEffort.length)} وظیفه</span>
            </div>

            <ErrorAlert error={effortQuery.error} />

            {effortQuery.isLoading ? (
              <Spinner />
            ) : visibleEffort.length === 0 ? (
              <Empty>وظیفه‌ای با این فیلترها یافت نشد.</Empty>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>شماره</th>
                        <th>عنوان</th>
                        <th>وضعیت</th>
                        <th>مهلت انجام</th>
                        <th>تخمین</th>
                        <th>تأییدشده</th>
                        <th>انحراف</th>
                        <th>درصد تکمیل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEffort.map((row) => (
                        <tr key={row.workTaskId} className={row.isOverdue ? 'row-overdue' : ''}>
                          <td>
                            <button
                              type="button"
                              className="link-btn deadline-link"
                              onClick={() => setHistoryTarget({ kind: 'task', id: row.workTaskId, number: row.taskNumber })}
                              title="مشاهده سوابق اقدام"
                            >
                              <Icon name="clock" size={15} />
                              {row.taskNumber}
                            </button>
                          </td>
                          <td className="wrap">{row.title}</td>
                          <td>{taskStatusLabel(row.status)}</td>
                          <td>
                            <span className={`deadline-chip ${row.isOverdue ? 'is-overdue' : ''}`}>
                              <Icon name={row.isOverdue ? 'alert' : 'clock'} size={14} />
                              {formatDate(row.dueDate)}
                            </span>
                          </td>
                          <td>{formatNumber(row.estimatedHours)}</td>
                          <td>{formatNumber(row.approvedHours)}</td>
                          <td
                            style={{
                              color: (row.deviationPercent ?? 0) > 0 ? 'var(--error)' : 'var(--success)',
                            }}
                          >
                            {formatPercent(row.deviationPercent)}
                          </td>
                          <td>{formatPercent(row.completionPercentage)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th colSpan={4}>جمع</th>
                        <th>{formatNumber(effortTotals.estimated)}</th>
                        <th>{formatNumber(effortTotals.approved)}</th>
                        <th colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </Card>

      <p className="small muted">
        این شاخص‌ها صرفاً ابزار تحلیل هستند؛ قضاوت درباره کیفیت کار افراد باید با در نظر گرفتن پیچیدگی، نوع کار و
        شرایط زمانی انجام شود.
      </p>

      {historyTarget?.kind === 'request' ? (
        <RequestHistoryModal
          id={historyTarget.id}
          number={historyTarget.number}
          onClose={() => setHistoryTarget(null)}
        />
      ) : null}
      {historyTarget?.kind === 'task' ? (
        <TaskHistoryModal
          id={historyTarget.id}
          number={historyTarget.number}
          onClose={() => setHistoryTarget(null)}
        />
      ) : null}
    </>
  )
}

function HistoryFrame({ number, title, subtitle, isLoading, error, onClose, children }) {
  return (
    <Modal
      title={`سوابق اقدام — ${number}`}
      subtitle={subtitle}
      icon="clock"
      size="lg"
      onClose={onClose}
    >
      <div className="activity-modal">
        <div className="activity-head">
          <div>
            <h3>{title}</h3>
            <span className="small muted">جدول زمانی اقدامها به ترتیب آخرین تغییرات</span>
          </div>
          <span className="activity-live"><span /> به روز</span>
        </div>
        {isLoading ? (
          <Spinner />
        ) : error ? (
          <ErrorAlert error={error} />
        ) : (
          <div className="activity-list">{children}</div>
        )}
      </div>
    </Modal>
  )
}

function ActivityRow({ tone = 'primary', title, meta, note, time }) {
  return (
    <div className={`activity-row activity-${tone}`}>
      <span className="activity-dot" aria-hidden="true" />
      <div className="activity-body">
        <div className="activity-row-head">
          <strong>{title}</strong>
          {time ? <time>{formatDateTime(time)}</time> : null}
        </div>
        {meta ? <div className="activity-meta">{meta}</div> : null}
        {note ? <p className="activity-note">{note}</p> : null}
      </div>
    </div>
  )
}

function RequestHistoryModal({ id, number, onClose }) {
  const { data, isLoading, error } = useGetRequestQuery(id)

  return (
    <HistoryFrame
      number={number}
      title={data?.subject ?? 'درخواست'}
      subtitle="سوابق ثبتشده در سراسر چرخه درخواست"
      isLoading={isLoading}
      error={error}
      onClose={onClose}
    >
      {(data?.history ?? []).length === 0 ? (
        <Empty>اقدامی برای این درخواست ثبت نشده است.</Empty>
      ) : (
        [...data.history].reverse().map((entry) => (
          <ActivityRow
            key={entry.id}
            tone={entry.toStatus === 9 ? 'danger' : entry.toStatus === 8 ? 'success' : 'primary'}
            title={HISTORY_ACTION[entry.action] ?? 'اقدام'}
            meta={[
              entry.performedByName || 'کاربر نامشخص',
              entry.fromStatus ? requestStatusLabel(entry.fromStatus) : null,
              entry.toStatus ? `→ ${requestStatusLabel(entry.toStatus)}` : null,
            ].filter(Boolean).join('  •  ')}
            note={entry.note}
            time={entry.createdAt}
          />
        ))
      )}
    </HistoryFrame>
  )
}

function TaskHistoryModal({ id, number, onClose }) {
  const { data: task, isLoading: taskLoading, error: taskError } = useGetTaskQuery(id)
  const { data: logs, isLoading: logsLoading, error: logsError } = useGetWorkLogsQuery(
    { workTaskId: id, pageSize: 100 },
    { skip: !id },
  )

  const rows = useMemo(() => {
    const items = []
    if (task) {
      items.push({
        id: 'task-created',
        title: 'ثبت وظیفه',
        meta: task.createdByName ? `توسط ${task.createdByName}` : '',
        time: task.startDate,
        tone: 'primary',
      })
      ;(task.assignments ?? []).forEach((assignment) =>
        items.push({
          id: `assignment-${assignment.id}`,
          title: assignment.isActive ? 'ارجاع به کارشناس' : 'لغو ارجاع',
          meta: assignment.userFullName || 'کارشناس نامشخص',
          time: assignment.assignedAt,
          tone: assignment.isActive ? 'primary' : 'muted',
        }),
      )
      ;(logs?.items ?? []).forEach((log) =>
        items.push({
          id: `log-${log.id}`,
          title: 'ثبت گزارش کارکرد',
          meta: `${log.userFullName || 'کاربر نامشخص'}  •  ${formatNumber(log.hoursSpent)} ساعت  •  ${log.approvalStatus === 2 ? 'تأییدشده' : log.approvalStatus === 3 ? 'ردشده' : 'در انتظار تأیید'}`,
          note: log.description,
          time: log.createdAt,
          tone: log.approvalStatus === 2 ? 'success' : 'primary',
        }),
      )
    }
    return items.sort((a, b) => new Date(b.time ?? 0) - new Date(a.time ?? 0))
  }, [task, logs])

  return (
    <HistoryFrame
      number={number}
      title={task?.title ?? 'وظیفه'}
      subtitle="سوابق ارجاعها و گزارشهای کارکرد وظیفه"
      isLoading={taskLoading || logsLoading}
      error={taskError || logsError}
      onClose={onClose}
    >
      {rows.length === 0 ? (
        <Empty>اقدامی برای این وظیفه ثبت نشده است.</Empty>
      ) : (
        rows.map((row) => (
          <ActivityRow
            key={row.id}
            tone={row.tone}
            title={row.title}
            meta={row.meta}
            note={row.note}
            time={row.time}
          />
        ))
      )}
    </HistoryFrame>
  )
}

function CountTable({ rows, labelFor }) {
  if (!rows.length) {
    return <div className="empty">داده‌ای وجود ندارد.</div>
  }

  return (
    <table className="data">
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.key}-${index}`}>
            <td>{labelFor ? labelFor(row.key) : row.key}</td>
            <td style={{ textAlign: 'left' }}>{formatNumber(row.count)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
