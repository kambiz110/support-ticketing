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
import { Badge, Card, ErrorAlert, Empty, Field, Modal, Pagination, Spinner } from '../../components/ui'
import { PRIORITY, TASK_STATUS } from '../../lib/statusMaps'
import { formatDate, formatHours, formatPercent } from '../../lib/format'

const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']
const PAGE_SIZE = 10

export default function TasksPage() {
  const canManage = useSelector((state) => selectHasRole(state, SUPERVISORS))
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [assignedToMe, setAssignedToMe] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  const query = useMemo(
    () => ({ page, pageSize: PAGE_SIZE, status: status || undefined, assignedToMe: assignedToMe || undefined }),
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
            تعریف وظیفه
          </button>
        ) : null}
      </div>

      <Card>
        <div className="row" style={{ marginBottom: 14 }}>
          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(1) }}
            style={{ maxWidth: 220 }}
          >
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(TASK_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>

          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(event) => { setAssignedToMe(event.target.checked); setPage(1) }}
              style={{ width: 'auto' }}
            />
            فقط وظایف من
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
                  {data.items.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <Link to={`/tasks/${task.id}`}>{task.taskNumber}</Link>
                      </td>
                      <td className="wrap">
                        {task.title}
                        {task.relatedRequestNumber ? (
                          <div className="small muted">درخواست: {task.relatedRequestNumber}</div>
                        ) : null}
                      </td>
                      <td>
                        <Badge map={TASK_STATUS} value={task.status} />
                      </td>
                      <td>
                        <Badge map={PRIORITY} value={task.priority} />
                      </td>
                      <td>{task.assigneeNames.join('، ') || '—'}</td>
                      <td style={{ color: task.isOverdue ? 'var(--danger)' : undefined }}>{formatDate(task.dueDate)}</td>
                      <td>{formatHours(task.estimatedHours)}</td>
                      <td>{formatHours(task.effortConsumedHours)}</td>
                      <td>{formatPercent(task.effortProgressPercent)}</td>
                      <td>{formatPercent(task.completionPercentage)}</td>
                    </tr>
                  ))}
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
    <Modal title="تعریف وظیفه" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <Field label="عنوان وظیفه">
          <input value={form.title} onChange={(event) => update('title', event.target.value)} required />
        </Field>

        <div className="grid grid-2">
          <Field label="گروه تخصصی (اختیاری)">
            <select value={form.teamId} onChange={(event) => update('teamId', event.target.value)}>
              <option value="">—</option>
              {(teams.data ?? []).map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="نفرساعت تخمینی">
            <input
              type="number"
              min="0"
              step="0.5"
              value={form.estimatedHours}
              onChange={(event) => update('estimatedHours', event.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-2">
          <Field label="تاریخ شروع">
            <input type="date" value={form.startDate} onChange={(event) => update('startDate', event.target.value)} required />
          </Field>
          <Field label="مهلت پایان">
            <input type="date" value={form.dueDate} onChange={(event) => update('dueDate', event.target.value)} required />
          </Field>
        </div>

        <Field label="اولویت">
          <select value={form.priority} onChange={(event) => update('priority', event.target.value)}>
            {Object.entries(PRIORITY).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="مسئولان" hint="می‌توانید چند کارشناس انتخاب کنید.">
          <div className="grid grid-2" style={{ gap: 6 }}>
            {(users.data?.items ?? []).map((user) => (
              <label key={user.id} className="row small" style={{ gap: 6 }}>
                <input
                  type="checkbox"
                  checked={assigneeIds.includes(user.id)}
                  onChange={() => toggleAssignee(user.id)}
                  style={{ width: 'auto' }}
                />
                {user.fullName}
              </label>
            ))}
          </div>
        </Field>

        <Field label="شرح وظیفه">
          <textarea value={form.description} onChange={(event) => update('description', event.target.value)} />
        </Field>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            ثبت وظیفه
          </button>
        </div>
      </form>
    </Modal>
  )
}
