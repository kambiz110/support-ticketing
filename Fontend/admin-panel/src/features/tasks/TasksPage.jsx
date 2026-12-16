import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  useCreateTaskMutation,
  useGetTasksQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Empty, Field, InfoAlert, Modal, Pagination, Spinner } from '../../components/ui'
import { PRIORITY, TASK_STATUS } from '../../lib/statusMaps'
import { formatDate, formatHours, formatPercent } from '../../lib/format'
import PersianDatePicker from '../../components/PersianDatePicker'

const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']
const MANAGERS = ['SystemAdministrator', 'ITManager']
const PAGE_SIZE = 10

function SvgIcon({ path, className = 'icon' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={path} />
    </svg>
  )
}

const ICONS = {
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  filter: 'M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z',
  taskDoc:
    'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
  calendar:
    'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z',
  team:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  clock:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  flag: 'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  notes:
    'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  openLink:
    'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
}

export default function TasksPage() {
  const roles = useSelector((state) => state.auth.user?.roles ?? [])
  const canManage = useSelector((state) => selectHasRole(state, SUPERVISORS))
  const isManager = useSelector((state) => selectHasRole(state, MANAGERS))
  const isSupervisor = roles.includes('ITSupervisor')
  const isExpert = roles.includes('ITExpert')
  const scopeNote = isManager
    ? null
    : isSupervisor
      ? 'محدوده نمایش شما: وظایف گروه‌ها و اعضای گروه شما.'
      : isExpert
        ? 'محدوده نمایش شما: فقط وظایف تخصیص‌یافته مستقیم به خودتان.'
        : 'محدوده نمایش شما: فقط وظایف تخصیص‌یافته به خودتان.'

  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [assignedToMe, setAssignedToMe] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  const query = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      status: status || undefined,
      assignedToMe: assignedToMe || undefined,
    }),
    [page, status, assignedToMe],
  )

  const { data, isLoading, error } = useGetTasksQuery(query)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>وظایف و مأموریت‌ها</h1>
          <p className="subtitle">تعریف وظیفه، تخصیص چندمسئولی و پیگیری نفرساعت</p>
        </div>
        {canManage ? (
          <button type="button" className="btn" onClick={() => setShowCreate(true)}>
            <SvgIcon path={ICONS.plus} />
            تعریف وظیفه
          </button>
        ) : null}
      </div>

      {scopeNote ? <InfoAlert>{scopeNote}</InfoAlert> : null}

      <Card>
        <div className="toolbar">
          <div className="row" style={{ gap: 8 }}>
            <SvgIcon path={ICONS.filter} className="icon field-icon" />
            <select
              aria-label="فیلتر وضعیت وظیفه"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">همه وضعیت‌ها</option>
              {Object.entries(TASK_STATUS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(event) => {
                setAssignedToMe(event.target.checked)
                setPage(1)
              }}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>فقط وظایف من</span>
          </label>
        </div>

        <ErrorAlert error={error} />

        {isLoading ? (
          <Spinner />
        ) : data?.items?.length ? (
          <>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>شماره</th>
                    <th>عنوان</th>
                    <th>وضعیت</th>
                    <th>اولویت</th>
                    <th>مسئولان</th>
                    <th>مهلت</th>
                    <th>تخمین</th>
                    <th>مصرف‌شده</th>
                    <th>پیشرفت مصرف</th>
                    <th>درصد تکمیل</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((task) => {
                    const completion = Math.max(0, Math.min(100, Number(task.completionPercentage ?? 0)))
                    return (
                      <tr key={task.id}>
                        <td>
                          <Link
                            to={`/tasks/${task.id}`}
                            className="chip chip-primary"
                            style={{ textDecoration: 'none' }}
                          >
                            <span>{task.taskNumber}</span>
                            <SvgIcon path={ICONS.openLink} />
                          </Link>
                        </td>
                        <td className="wrap">
                          <div style={{ fontWeight: 500 }}>{task.title}</div>
                        </td>
                        <td>
                          <Badge map={TASK_STATUS} value={task.status} />
                        </td>
                        <td>
                          <Badge map={PRIORITY} value={task.priority} />
                        </td>
                        <td className="wrap">
                          {task.assigneeNames?.length ? (
                            <div className="row" style={{ gap: 4 }}>
                              {task.assigneeNames.map((name) => (
                                <span className="chip chip-muted" key={name}>
                                  {name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td
                          style={{
                            color: task.isOverdue ? 'var(--error)' : undefined,
                            fontWeight: task.isOverdue ? 600 : undefined,
                          }}
                        >
                          {formatDate(task.dueDate)}
                        </td>
                        <td>{formatHours(task.estimatedHours)}</td>
                        <td>{formatHours(task.effortConsumedHours)}</td>
                        <td>
                          <span className="chip chip-tertiary">{formatPercent(task.effortProgressPercent)}</span>
                        </td>
                        <td style={{ minWidth: 132 }}>
                          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                            <span className="small" style={{ fontWeight: 600 }}>
                              {formatPercent(task.completionPercentage)}
                            </span>
                          </div>
                          <div className="progress" aria-hidden="true">
                            <span style={{ width: `${completion}%` }} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} totalCount={data.totalCount} onChange={setPage} />
          </>
        ) : (
          <Empty>وظیفه‌ای مطابق فیلترها یافت نشد.</Empty>
        )}
      </Card>

      {showCreate ? <CreateTaskModal onClose={() => setShowCreate(false)} /> : null}
    </>
  )
}

function CreateTaskModal({ onClose }) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    teamId: '',
    startDate: '',
    dueDate: '',
    estimatedHours: '',
    priority: '2',
  })
  const [assigneeIds, setAssigneeIds] = useState([])
  const [message, setMessage] = useState('')

  const [createTask, { isLoading }] = useCreateTaskMutation()
  const teams = useGetTeamsQuery({})
  const users = useGetUsersQuery({ pageSize: 100, isActive: true })

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const toggleAssignee = (id) =>
    setAssigneeIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await createTask({
        title: form.title,
        description: form.description || null,
        teamId: form.teamId || null,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : new Date().toISOString(),
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : new Date().toISOString(),
        estimatedHours: Number(form.estimatedHours || 0),
        priority: Number(form.priority),
        assigneeIds,
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'تعریف وظیفه انجام نشد.')
    }
  }

  return (
    <Modal title="تعریف وظیفه جدید" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section">
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.taskDoc} />
            </span>
            <div>
              <h3>مشخصات و زمان‌بندی وظیفه</h3>
              <p className="small muted">عنوان، گروه تخصصی، بازه زمانی و برآورد نفرساعت را مشخص کنید</p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.taskDoc} className="icon field-icon" />
                <span>عنوان وظیفه</span>
              </>
            }
          >
            <input
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              placeholder="مثلاً راه‌اندازی سوییچ شبکه طبقه دوم"
              required
            />
          </Field>

          <div className="form-grid">
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.team} className="icon field-icon" />
                  <span>گروه تخصصی (اختیاری)</span>
                </>
              }
            >
              <select value={form.teamId} onChange={(event) => update('teamId', event.target.value)}>
                <option value="">انتخاب گروه تخصصی…</option>
                {(teams.data ?? []).map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.clock} className="icon field-icon" />
                  <span>نفرساعت تخمینی</span>
                </>
              }
            >
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.estimatedHours}
                onChange={(event) => update('estimatedHours', event.target.value)}
                placeholder="مثلاً ۸"
              />
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>تاریخ شروع</span>
                </>
              }
            >
              <PersianDatePicker
                value={form.startDate}
                onChange={(date) => update('startDate', date ? date : '')}
                required
              />
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>مهلت پایان</span>
                </>
              }
            >
              <PersianDatePicker
                value={form.dueDate}
                onChange={(date) => update('dueDate', date ? date : '')}
                required
              />
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.flag} className="icon field-icon" />
                  <span>اولویت</span>
                </>
              }
              className="span-2"
            >
              <select value={form.priority} onChange={(event) => update('priority', event.target.value)}>
                {Object.entries(PRIORITY).map(([value, meta]) => (
                  <option key={value} value={value}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.team} />
            </span>
            <div style={{ flex: 1 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3>تخصیص مسئولان</h3>
                <span className="chip chip-primary">{assigneeIds.length} نفر انتخاب‌شده</span>
              </div>
              <p className="small muted">می‌توانید یک یا چند کارشناس را به این وظیفه اختصاص دهید</p>
            </div>
          </div>

          <div className="check-list">
            {(users.data?.items ?? []).map((user) => {
              const checked = assigneeIds.includes(user.id)
              return (
                <label
                  key={user.id}
                  className={`check-option${checked ? ' checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAssignee(user.id)}
                  />
                  <span className="check-option-label">{user.fullName}</span>
                </label>
              )
            })}
          </div>
        </div>

        <div className="form-section" style={{ marginBottom: 0 }}>
          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>شرح وظیفه</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              placeholder="جزئیات فنی، نیازمندی‌ها یا نکات هماهنگی را وارد کنید…"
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
            {isLoading ? 'در حال ثبت…' : 'ثبت وظیفه'}
          </button>
        </div>
      </form>
    </Modal>
  )
}