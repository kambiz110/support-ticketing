import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import {
  useChangeTaskStatusMutation,
  useCreateWorkLogMutation,
  useGetTaskQuery,
  useGetWorkLogsQuery,
  useSetTaskProgressMutation,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Field, Modal, Spinner } from '../../components/ui'
import { TASK_STATUS, WORKLOG_STATUS } from '../../lib/statusMaps'
import { formatDate, formatHours, formatPercent } from '../../lib/format'

const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']

const NEXT_STATUS = [
  { value: 3, label: 'پذیرش وظیفه' },
  { value: 4, label: 'شروع کار' },
  { value: 5, label: 'مسدود شد' },
  { value: 6, label: 'متوقف شد' },
  { value: 7, label: 'تکمیل شد' },
  { value: 8, label: 'تأیید نهایی' },
  { value: 9, label: 'لغو وظیفه' },
]

export default function TaskDetailPage() {
  const { id } = useParams()
  const canManage = useSelector((state) => selectHasRole(state, SUPERVISORS))

  const { data, isLoading, error } = useGetTaskQuery(id)
  const logs = useGetWorkLogsQuery({ workTaskId: id, pageSize: 50 })
  const [changeStatus] = useChangeTaskStatusMutation()
  const [progressOpen, setProgressOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)

  if (isLoading) return <Spinner />
  if (error) return <ErrorAlert error={error} />
  if (!data) return null

  return (
    <>
      <div className="page-head">
        <div>
          <p className="small muted">
            <Link to="/tasks">وظایف</Link> / {data.taskNumber}
          </p>
          <h1>{data.title}</h1>
          <p className="subtitle">
            {data.teamName || 'بدون گروه'} — ایجاد توسط {data.createdByName}
            {data.relatedRequestNumber ? ` — درخواست ${data.relatedRequestNumber}` : ''}
          </p>
        </div>
        <div className="row">
          <Badge map={TASK_STATUS} value={data.status} />
          <button type="button" className="btn btn-soft" onClick={() => setLogOpen(true)}>
            ثبت گزارش کارکرد
          </button>
        </div>
      </div>

      <div className="grid grid-4">
        <div className="stat">
          <div className="stat-label">نفرساعت تخمینی</div>
          <div className="stat-value">{formatHours(data.estimatedHours)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">نفرساعت تأییدشده</div>
          <div className="stat-value">{formatHours(data.effortConsumedHours)}</div>
          <div className="stat-note">در انتظار تأیید: {formatHours(data.pendingHours)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">پیشرفت بر اساس نفرساعت</div>
          <div className="stat-value">{formatPercent(data.effortProgressPercent)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">درصد تکمیل واقعی</div>
          <div className="stat-value">{formatPercent(data.completionPercentage)}</div>
          <div className="progress" style={{ marginTop: 8 }}>
            <span style={{ width: `${data.completionPercentage}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="مشخصات وظیفه">
          <table className="data">
            <tbody>
              <tr>
                <th>تاریخ شروع</th>
                <td>{formatDate(data.startDate)}</td>
              </tr>
              <tr>
                <th>مهلت پایان</th>
                <td>{formatDate(data.dueDate)}</td>
              </tr>
              <tr>
                <th>مسئولان</th>
                <td>
                  {data.assignments
                    .filter((assignment) => assignment.isActive)
                    .map((assignment) => assignment.userFullName)
                    .join('، ') || '—'}
                </td>
              </tr>
              <tr>
                <th>وضعیت مهلت</th>
                <td>{data.isOverdue ? 'عقب‌افتاده' : 'در محدوده زمان'}</td>
              </tr>
            </tbody>
          </table>
          {data.description ? (
            <p className="small muted" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
              {data.description}
            </p>
          ) : null}
        </Card>

        <Card title="اقدامات">
          <div className="row">
            {NEXT_STATUS.filter((item) => canManage || ![8, 9].includes(item.value)).map((item) => (
              <button
                key={item.value}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => changeStatus({ id, targetStatus: item.value })}
              >
                {item.label}
              </button>
            ))}
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setProgressOpen(true)}>
              ثبت درصد پیشرفت
            </button>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            درصد تکمیل واقعی مستقل از نفرساعت مصرف‌شده است و با تأیید گزارش کارکرد ثبت می‌شود.
          </p>
        </Card>
      </div>

      <Card title="گزارش‌های کارکرد">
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
                    <td>{log.userFullName}</td>
                    <td>{formatHours(log.hoursSpent)}</td>
                    <td>{log.completionPercentage === null ? '—' : formatPercent(log.completionPercentage)}</td>
                    <td className="wrap">{log.description}</td>
                    <td>
                      <Badge map={WORKLOG_STATUS} value={log.approvalStatus} />
                      {log.rejectionReason ? <div className="small muted">دلیل: {log.rejectionReason}</div> : null}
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

      {progressOpen ? <ProgressModal id={id} onClose={() => setProgressOpen(false)} /> : null}
      {logOpen ? <WorkLogModal id={id} onClose={() => setLogOpen(false)} /> : null}
    </>
  )
}

function ProgressModal({ id, onClose }) {
  const [percentage, setPercentage] = useState(50)
  const [message, setMessage] = useState('')
  const [setProgress, { isLoading }] = useSetTaskProgressMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await setProgress({ id, percentage: Number(percentage) }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت پیشرفت انجام نشد.')
    }
  }

  return (
    <Modal title="ثبت درصد پیشرفت" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <Field label="درصد تکمیل (۰ تا ۱۰۰)">
          <input
            type="number"
            min="0"
            max="100"
            value={percentage}
            onChange={(event) => setPercentage(event.target.value)}
          />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            ثبت
          </button>
        </div>
      </form>
    </Modal>
  )
}

function WorkLogModal({ id, onClose }) {
  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    workDate: today,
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
        workDate: new Date(form.workDate).toISOString(),
        hoursSpent: Number(form.hoursSpent),
        description: form.description,
        completionPercentage: form.completionPercentage === '' ? null : Number(form.completionPercentage),
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت گزارش کارکرد انجام نشد.')
    }
  }

  return (
    <Modal title="ثبت گزارش کارکرد" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <div className="grid grid-2">
          <Field label="تاریخ کار">
            <input type="date" value={form.workDate} onChange={(event) => update('workDate', event.target.value)} required />
          </Field>
          <Field label="ساعت کارکرد" hint="بیشتر از صفر و حداکثر ۲۴ ساعت">
            <input
              type="number"
              min="0.25"
              max="24"
              step="0.25"
              value={form.hoursSpent}
              onChange={(event) => update('hoursSpent', event.target.value)}
              required
            />
          </Field>
        </div>

        <Field label="درصد پیشرفت وظیفه (اختیاری)" hint="پس از تأیید مدیر، درصد تکمیل وظیفه را تعیین می‌کند.">
          <input
            type="number"
            min="0"
            max="100"
            value={form.completionPercentage}
            onChange={(event) => update('completionPercentage', event.target.value)}
          />
        </Field>

        <Field label="شرح فعالیت">
          <textarea value={form.description} onChange={(event) => update('description', event.target.value)} required />
        </Field>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            ثبت گزارش
          </button>
        </div>
      </form>
    </Modal>
  )
}
