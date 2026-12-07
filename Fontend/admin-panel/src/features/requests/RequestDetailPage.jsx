import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import {
  useAcceptRequestMutation,
  useAddRequestCommentMutation,
  useAssignRequestMutation,
  useChangeRequestStatusMutation,
  useGetRequestQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Field, Modal, Spinner } from '../../components/ui'
import { HISTORY_ACTION, PRIORITY, REQUEST_STATUS } from '../../lib/statusMaps'
import { formatDate, formatDateTime } from '../../lib/format'

const REVIEWERS = ['SystemAdministrator', 'ITManager']
const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']

export default function RequestDetailPage() {
  const { id } = useParams()
  const isReviewer = useSelector((state) => selectHasRole(state, REVIEWERS))
  const isStaff = useSelector((state) => selectHasRole(state, STAFF))

  const { data, isLoading, error } = useGetRequestQuery(id)
  const [assignOpen, setAssignOpen] = useState(false)
  const [statusAction, setStatusAction] = useState(null)
  const [comment, setComment] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [commentError, setCommentError] = useState('')

  const [accept] = useAcceptRequestMutation()
  const [addComment, { isLoading: isCommenting }] = useAddRequestCommentMutation()

  if (isLoading) return <Spinner />
  if (error) return <ErrorAlert error={error} />
  if (!data) return null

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
          <p className="small muted">
            <Link to="/requests">درخواست‌ها</Link> / {data.requestNumber}
          </p>
          <h1>{data.subject}</h1>
          <p className="subtitle">
            {data.serviceCategoryName} — {data.serviceTypeName}
          </p>
        </div>
        <div className="row">
          <Badge map={REQUEST_STATUS} value={data.status} />
          <Badge map={PRIORITY} value={data.priority} />
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="اطلاعات درخواست">
          <table className="data">
            <tbody>
              <tr>
                <th>درخواست‌دهنده</th>
                <td>{data.requesterName}</td>
              </tr>
              <tr>
                <th>واحد سازمانی</th>
                <td>{data.organizationalUnitName}</td>
              </tr>
              <tr>
                <th>تاریخ ثبت</th>
                <td>{formatDateTime(data.requestedAt)}</td>
              </tr>
              <tr>
                <th>تاریخ مورد نیاز</th>
                <td>{formatDate(data.requiredDate)}</td>
              </tr>
              <tr>
                <th>مسئول فعلی</th>
                <td>{data.currentAssigneeName || '—'}</td>
              </tr>
              <tr>
                <th>مهلت ارجاع</th>
                <td>{formatDate(data.assignmentDueAt)}</td>
              </tr>
              <tr>
                <th>زمان رفع</th>
                <td>{formatDateTime(data.resolvedAt)}</td>
              </tr>
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
            {data.description}
          </p>
        </Card>

        <div className="grid" style={{ gap: 14 }}>
          <Card title="اقدامات">
            <div className="row">
              {isReviewer ? (
                <>
                  <button type="button" className="btn btn-soft" onClick={() => setAssignOpen(true)}>
                    ارجاع / ارجاع مجدد
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStatusAction({ target: 2, title: 'بررسی درخواست', needsReason: false })}
                  >
                    شروع بررسی
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStatusAction({ target: 3, title: 'درخواست اطلاعات تکمیلی', needsReason: true })}
                  >
                    نیازمند اطلاعات
                  </button>
                </>
              ) : null}

              {isStaff && data.status === 5 ? (
                <button type="button" className="btn btn-soft" onClick={() => accept(id)}>
                  پذیرش ارجاع
                </button>
              ) : null}

              {isStaff ? (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStatusAction({ target: 8, title: 'اعلام رفع مشکل', needsReason: false })}
                  >
                    رفع شد
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStatusAction({ target: 10, title: 'بستن درخواست', needsReason: false })}
                  >
                    بستن
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setStatusAction({ target: 6, title: 'شروع کار', needsReason: false })}
                  >
                    شروع کار
                  </button>
                </>
              ) : null}

              {isReviewer ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setStatusAction({ target: 9, title: 'رد درخواست', needsReason: true })}
                >
                  رد درخواست
                </button>
              ) : null}
            </div>
            <p className="small muted" style={{ marginTop: 10 }}>
              فقط انتقال‌های مجاز در سمت سرور پذیرفته می‌شوند؛ رد درخواست بدون دلیل ممکن نیست.
            </p>
          </Card>

          <Card title="تاریخچه ارجاع">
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
                        {assignment.isCurrent ? <span className="badge badge-primary" style={{ marginInlineStart: 8 }}>جاری</span> : null}
                      </div>
                      <div className="small muted">
                        ارجاع توسط {assignment.assignedByName} — {formatDateTime(assignment.assignedAt)} — مهلت: {formatDate(assignment.dueAt)}
                      </div>
                      {assignment.note ? <div className="small">{assignment.note}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="گفت‌وگو">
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

          <form onSubmit={submitComment} style={{ marginTop: 14 }}>
            {commentError ? <div className="alert alert-error" style={{ marginBottom: 10 }}>{commentError}</div> : null}
            <Field label="توضیح جدید">
              <textarea value={comment} onChange={(event) => setComment(event.target.value)} required />
            </Field>
            {isStaff ? (
              <label className="row small" style={{ gap: 6, marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(event) => setIsInternal(event.target.checked)}
                  style={{ width: 'auto' }}
                />
                یادداشت داخلی (فقط برای کارکنان فناوری اطلاعات)
              </label>
            ) : null}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn" disabled={isCommenting}>
                ثبت توضیح
              </button>
            </div>
          </form>
        </Card>

        <Card title="تاریخچه وضعیت">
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
                  {item.note ? <div className="small">{item.note}</div> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {data.relatedTaskIds?.length ? (
        <Card title="وظایف مرتبط">
          <div className="row">
            {data.relatedTaskIds.map((taskId) => (
              <Link key={taskId} className="btn btn-ghost btn-sm" to={`/tasks/${taskId}`}>
                مشاهده وظیفه
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {assignOpen ? <AssignModal id={id} onClose={() => setAssignOpen(false)} /> : null}
      {statusAction ? (
        <StatusModal
          id={id}
          action={statusAction}
          onClose={() => setStatusAction(null)}
        />
      ) : null}
    </>
  )
}

function AssignModal({ id, onClose }) {
  const [teamId, setTeamId] = useState('')
  const [userId, setUserId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [assignRequest, { isLoading }] = useAssignRequestMutation()
  const teams = useGetTeamsQuery({})
  const users = useGetUsersQuery({ pageSize: 500, isActive: true })

  const selectedTeam = (teams.data ?? []).find((team) => team.id === teamId) ?? null
  const teamMembers = (selectedTeam?.members ?? []).filter((member) => member.isActive !== false)
  const expertOptions = teamId
    ? teamMembers.map((member) => ({
        id: member.userId,
        label: member.isLeader ? `${member.userFullName} (سرگروه)` : member.userFullName,
      }))
    : (users.data?.items ?? []).map((user) => ({ id: user.id, label: user.fullName }))

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await assignRequest({
        id,
        assignedToTeamId: teamId || null,
        assignedToUserId: userId || null,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        note: note || null,
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ارجاع انجام نشد.')
    }
  }

  return (
    <Modal title="ارجاع درخواست" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <Field label="گروه تخصصی">
          <select
            value={teamId}
            onChange={(event) => {
              setTeamId(event.target.value)
              setUserId('')
            }}
          >
            <option value="">— انتخاب نشده —</option>
            {(teams.data ?? []).filter((team) => team.isActive !== false).map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="کارشناس"
          hint={
            teamId
              ? 'اعضای گروه انتخاب‌شده؛ برای ارجاع به کل گروه خالی بگذارید.'
              : 'ارجاع به گروه یا کارشناس الزامی است.'
          }
        >
          <select value={userId} onChange={(event) => setUserId(event.target.value)}>
            <option value="">
              {teamId ? '— ارجاع به کل گروه —' : '— انتخاب نشده —'}
            </option>
            {expertOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          {teamId && teamMembers.length === 0 ? (
            <span className="small muted">
              این گروه هنوز عضوی ندارد؛ در صفحه «تیم‌ها» عضو اضافه کنید یا فقط گروه را ارجاع دهید.
            </span>
          ) : null}
        </Field>

        <div className="grid grid-2">
          <Field label="مهلت انجام (اختیاری)">
            <input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
          </Field>
          <Field label="توضیح ارجاع">
            <input value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            ثبت ارجاع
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
    <Modal title={action.title} onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 12 }}>{message}</div> : null}
      <form onSubmit={submit}>
        {action.needsReason ? (
          <Field label="دلیل (الزامی)">
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} required />
          </Field>
        ) : (
          <Field label="توضیح (اختیاری)">
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        )}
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
