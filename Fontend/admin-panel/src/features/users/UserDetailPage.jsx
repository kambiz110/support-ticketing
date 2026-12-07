import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  useGetUserQuery,
  useGetUserSkillsQuery,
  useAssignUserSkillMutation,
  useUpdateUserSkillLevelMutation,
  useRemoveUserSkillMutation,
  useGetSkillsQuery,
} from '../../app/api'
import { Card, Modal, Field, InfoAlert, Snackbar } from '../../components/ui'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'
import { ROLE_LABELS } from '../../lib/statusMaps'

export default function UserDetailPage() {
  const { id } = useParams()
  const [modalOpen, setModalOpen] = useState(false)
  const [assignError, setAssignError] = useState('')
  const [skillError, setSkillError] = useState('')
  const [busySkill, setBusySkill] = useState(null)
  const [toast, setToast] = useState(null)

  const { data: user, isLoading: userLoading } = useGetUserQuery(id)
  const { data: skills } = useGetSkillsQuery()
  const { data: userSkills, isLoading: skillsLoading, refetch } = useGetUserSkillsQuery(id)
  const assign = useAssignUserSkillMutation()
  const updateLevel = useUpdateUserSkillLevelMutation()
  const remove = useRemoveUserSkillMutation()

  if (userLoading) return <div className="empty">در حال بارگذاری اطلاعات کاربر…</div>
  if (!user) return <div className="empty">کاربری یافت نشد.</div>

  const assignedSkills = userSkills ?? []
  const availableSkills = (skills ?? [])
    .filter((s) => !assignedSkills.some((us) => us.skillId === s.id))
    .map((s) => ({ id: s.id, label: s.name }))

  // Without unwrap(), a rejected request was silent and the list simply kept its old values.
  const handleAssign = async (request) => {
    setAssignError('')
    try {
      await assign.mutate({ userId: id, ...request }).unwrap()
      setModalOpen(false)
      setToast({ message: 'مهارت به کاربر افزوده شد.', tone: 'success' })
      refetch()
    } catch (err) {
      setAssignError(err?.data?.detail ?? 'افزودن مهارت انجام نشد.')
    }
  }

  const handleUpdateLevel = async (skillId, level) => {
    setSkillError('')
    setBusySkill(skillId)
    try {
      await updateLevel.mutate({ userId: id, skillId, level }).unwrap()
      refetch()
    } catch (err) {
      setSkillError(err?.data?.detail ?? 'تغییر سطح مهارت انجام نشد.')
    } finally {
      setBusySkill(null)
    }
  }

  const handleRemove = async (skillId) => {
    if (!confirm('این مهارت از کاربر حذف شود؟')) return
    setSkillError('')
    setBusySkill(skillId)
    try {
      await remove.mutate({ userId: id, skillId }).unwrap()
      setToast({ message: 'مهارت از کاربر حذف شد.', tone: 'success' })
      refetch()
    } catch (err) {
      setSkillError(err?.data?.detail ?? 'حذف مهارت انجام نشد.')
    } finally {
      setBusySkill(null)
    }
  }

  return (
    <div className="grid">
      <div className="page-head">
        <div className="profile">
          <span className="avatar avatar-lg" aria-hidden="true">{initialsOf(user.fullName)}</span>
          <div className="profile-meta">
            <div className="profile-name">{user.fullName}</div>
            <div className="small muted" dir="ltr">@{user.userName}</div>
            <div className="profile-chips">
              <span className={`badge badge-${user.isActive ? 'success' : 'warning'}`}>
                {user.isActive ? 'فعال' : 'غیرفعال'}
              </span>
              {user.roles?.length === 0 ? (
                <span className="chip chip-muted"><Icon name="shield" size={15} />بدون نقش</span>
              ) : (
                user.roles?.map((role) => (
                  <span key={role} className="chip chip-tertiary">
                    <Icon name="shield" size={15} />
                    {ROLE_LABELS[role] ?? role}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
        <Link className="btn btn-ghost" to="/users">
          <Icon name="back" size={18} />
          بازگشت به فهرست کاربران
        </Link>
      </div>

      <div className="detail-layout">
        <div className="grid">
          <Card title="مشخصات حساب">
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label"><Icon name="user" size={15} />نام کاربری</span>
                <span className="detail-value" dir="ltr">{user.userName}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="mail" size={15} />نشانی ایمیل</span>
                <span className="detail-value" dir="ltr">{user.email ?? '—'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="building" size={15} />واحد سازمانی</span>
                <span className="detail-value">{user.organizationalUnitName ?? 'بدون واحد'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="briefcase" size={15} />جایگاه شغلی</span>
                <span className="detail-value">{user.positionName ?? 'بدون جایگاه'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="check" size={15} />وضعیت حساب</span>
                <span className="detail-value">{user.isActive ? 'فعال و قابل ورود' : 'غیرفعال'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label"><Icon name="shield" size={15} />تعداد نقش‌ها</span>
                <span className="detail-value">{user.roles?.length ?? 0}</span>
              </div>
            </div>
          </Card>

          <Card
            title="مهارت‌های کاربر"
            action={
              <button className="btn btn-soft btn-sm" onClick={() => { setAssignError(''); setModalOpen(true) }}>
                <Icon name="plus" size={16} />
                افزودن مهارت
              </button>
            }
          >
            {skillError ? (
              <div className="alert alert-error" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="alert" size={18} />
                <span>{skillError}</span>
              </div>
            ) : null}
            {skillsLoading ? (
              <div className="muted">در حال بارگذاری…</div>
            ) : assignedSkills.length === 0 ? (
              <div className="empty">هیچ مهارتی برای این کاربر ثبت نشده است.</div>
            ) : (
              <div className="grid" style={{ gap: 8 }}>
                {assignedSkills.map((us) => (
                  <div key={us.id} className="skill-row">
                    <span className="skill-row-name">
                      <Icon name="star" size={16} />
                      {us.skillName}
                    </span>
                    <span className="level-meter" aria-label={`سطح ${us.level} از ۵`}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <span key={lvl} className={`level-bar${us.level >= lvl ? ' on' : ''}`} />
                      ))}
                    </span>
                    <span className="level-value">سطح {us.level}</span>
                    <div className="skill-row-actions">
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => handleUpdateLevel(us.skillId, Math.max(1, us.level - 1))}
                        disabled={busySkill === us.skillId || us.level <= 1}
                        title="کاهش سطح"
                        aria-label={`کاهش سطح ${us.skillName}`}
                      >
                        <Icon name="minus" size={16} />
                      </button>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => handleUpdateLevel(us.skillId, Math.min(5, us.level + 1))}
                        disabled={busySkill === us.skillId || us.level >= 5}
                        title="افزایش سطح"
                        aria-label={`افزایش سطح ${us.skillName}`}
                      >
                        <Icon name="plus" size={16} />
                      </button>
                      <button
                        className="icon-btn icon-btn-sm icon-btn-danger"
                        onClick={() => handleRemove(us.skillId)}
                        disabled={busySkill === us.skillId}
                        title="حذف مهارت"
                        aria-label={`حذف مهارت ${us.skillName}`}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="grid">
          <Card title="در یک نگاه">
            <div className="grid" style={{ gap: 12 }}>
              <div className="stat" style={{ boxShadow: 'none', background: 'var(--surface-container-low)' }}>
                <div className="stat-label">نقش‌های فعال</div>
                <div className="stat-value">{user.roles?.length ?? 0}</div>
              </div>
              <div className="stat" style={{ boxShadow: 'none', background: 'var(--surface-container-low)' }}>
                <div className="stat-label">مهارت‌های ثبت‌شده</div>
                <div className="stat-value">{assignedSkills.length}</div>
              </div>
            </div>
          </Card>

          <InfoAlert>
            سطح مهارت هر کارشناس از ۱ تا ۵ ثبت می‌شود و در انتخاب کارشناس برای ارجاع درخواست‌ها به کار می‌رود.
          </InfoAlert>
        </div>
      </div>

      {modalOpen && (
        <Modal
          title="افزودن مهارت به کاربر"
          subtitle={`مهارت جدید برای «${user.fullName}» ثبت می‌شود.`}
          icon="star"
          onClose={() => setModalOpen(false)}
        >
          <AssignForm
            skills={availableSkills}
            error={assignError}
            saving={assign.isLoading}
            onSave={handleAssign}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}

      <Snackbar message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </div>
  )
}

function AssignForm({ skills, error, saving, onSave, onCancel }) {
  const [skillId, setSkillId] = useState('')
  const [level, setLevel] = useState(1)

  const invalid = !skillId
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({ skillId, level })
  }

  return (
    <form onSubmit={submit}>
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <Field label="تخصص" icon="star" hint="الزامی">
        <select value={skillId} onChange={(e) => setSkillId(e.target.value)} required>
          <option value="">— انتخاب تخصص</option>
          {skills.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </Field>

      <Field label="سطح تسلط" icon="star" hint="۱ = مقدماتی، ۵ = خبره">
        <div className="row" style={{ gap: 6 }}>
          {[1, 2, 3, 4, 5].map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`btn ${level === lvl ? 'btn-soft' : 'btn-ghost'} btn-sm`}
              onClick={() => setLevel(lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>
      </Field>

      <div className="modal-actions">
        <span className="small muted">سطح انتخاب‌شده: {level}</span>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            {saving ? 'در حال افزودن…' : 'افزودن مهارت'}
          </button>
        </div>
      </div>
    </form>
  )
}
