import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import {
  useApproveWorkLogMutation,
  useGetWorkLogsQuery,
  useRejectWorkLogMutation,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Empty, Field, Modal, Pagination, Spinner } from '../../components/ui'
import { WORKLOG_STATUS } from '../../lib/statusMaps'
import { formatDate, formatDateTime, formatHours, formatPercent } from '../../lib/format'

const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']
const PAGE_SIZE = 15

export default function WorkLogsPage() {
  const canReview = useSelector((state) => selectHasRole(state, SUPERVISORS))
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [rejecting, setRejecting] = useState(null)

  const query = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      approvalStatus: status || undefined,
      onlyMine: onlyMine || undefined,
    }),
    [page, status, onlyMine],
  )

  const { data, isLoading, error } = useGetWorkLogsQuery(query)
  const [approve] = useApproveWorkLogMutation()

  return (
    <>
      <div className="page-head">
        <div>
          <h1>گزارش کارکرد</h1>
          <p className="subtitle">ثبت‌های کارکرد کارشناسان و بررسی مدیر یا سرپرست</p>
        </div>
      </div>

      <Card>
        <div className="row" style={{ marginBottom: 14 }}>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} style={{ maxWidth: 220 }}>
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(WORKLOG_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>

          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(event) => { setOnlyMine(event.target.checked); setPage(1) }}
              style={{ width: 'auto' }}
            />
            فقط گزارش‌های من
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
                    <th>وظیفه</th>
                    <th>کارشناس</th>
                    <th>تاریخ کار</th>
                    <th>ساعت</th>
                    <th>درصد اعلامی</th>
                    <th>شرح</th>
                    <th>وضعیت</th>
                    <th>بررسی</th>
                    <th>اقدام</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((log) => (
                    <tr key={log.id}>
                      <td>
                        {log.taskNumber}
                        <div className="small muted">{log.taskTitle}</div>
                      </td>
                      <td>{log.userFullName}</td>
                      <td>{formatDate(log.workDate)}</td>
                      <td>{formatHours(log.hoursSpent)}</td>
                      <td>{log.completionPercentage === null ? '—' : formatPercent(log.completionPercentage)}</td>
                      <td className="wrap">{log.description}</td>
                      <td>
                        <Badge map={WORKLOG_STATUS} value={log.approvalStatus} />
                        {log.rejectionReason ? <div className="small muted">دلیل: {log.rejectionReason}</div> : null}
                      </td>
                      <td className="small">
                        {log.approvedByName ? (
                          <>
                            {log.approvedByName}
                            <div className="muted">{formatDateTime(log.approvedAt)}</div>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {canReview && log.approvalStatus === 1 ? (
                          <div className="row" style={{ gap: 6 }}>
                            <button type="button" className="btn btn-sm" onClick={() => approve(log.id)}>
                              تأیید
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => setRejecting(log)}>
                              رد
                            </button>
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} totalCount={data.totalCount} onChange={setPage} />
          </>
        ) : (
          <Empty>گزارش کارکردی یافت نشد.</Empty>
        )}
      </Card>

      {rejecting ? <RejectModal log={rejecting} onClose={() => setRejecting(null)} /> : null}
    </>
  )
}

function RejectModal({ log, onClose }) {
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [reject, { isLoading }] = useRejectWorkLogMutation()

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await reject({ id: log.id, reason }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'رد گزارش انجام نشد.')
    }
  }

  return (
    <Modal title="رد گزارش کارکرد" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <Field label="دلیل رد (الزامی)">
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} required />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn btn-danger" disabled={isLoading}>
            ثبت رد
          </button>
        </div>
      </form>
    </Modal>
  )
}
