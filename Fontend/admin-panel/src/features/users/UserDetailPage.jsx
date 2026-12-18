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
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/statusMaps'

const SKILL_LEVEL_LABELS = {
  1: 'مقدماتی',
  2: 'قابل قبول',
  3: 'متوسط',
  4: 'پیشرفته',
  5: 'خبره',
}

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
  const [assign, assignState] = useAssignUserSkillMutation()
  const [updateLevel] = useUpdateUserSkillLevelMutation()
  const [remove] = useRemoveUserSkillMutation()

  if (userLoading) return <div className="empty">در حال بارگذاری اطلاعات کاربر…</div>
  if (!user) return <div className="empty">کاربری یافت نشد.</div>

  const assignedSkills = userSkills ?? []
  const availableSkills = (skills ?? [])
    .filter((s) => !assignedSkills.some((us) => us.skillId === s.id))
    .map((s) => ({ id: s.id, label: s.name }))

  const handleAssign = async (request) => {
    setAssignError('')
    try {
      await assign({ userId: id, ...request }).unwrap()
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
      await updateLevel({ userId: id, skillId, level }).unwrap()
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
      await remove({ userId: id, skillId }).unwrap()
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
          <span className="avatar avatar-lg" aria-hidden="true">
            {initialsOf(user.fullName)}
          </span>
          <div className="profile-meta">
            <div className="profile-name">{user.fullName}</div>
            <div className="row" style={{ gap: 8 }}>
              <span className="small muted" dir="ltr">
                @{user.userName}
              </span>
              {user.rank ? <span className="chip chip-muted">{user.rank}</span> : null}
            </div>
            <div className="profile-chips">
              <span className={`badge badge-${user.isActive ? 'success' : 'warning'}`}>
                {user.isActive ? 'فعال' : 'غیرفعال'}
              </span>
              {user.roles?.length === 0 ? (
                <span className="chip chip-muted">
                  <Icon name="shield" size={15} />
                  <span>بدون نقش</span>
                </span>
              ) : (
                user.roles?.map((role) => (
                  <span key={role} className="chip chip-tertiary">
                    <Icon name="shield" size={15} />
                    <span>{ROLE_LABELS[role] ?? role}</span>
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
        <div className="grid" style={{ gap: 16 }}>
          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon" aria-hidden="true">
                  <Icon name="user" size={18} />
                </span>
                <h2>مشخصات حساب</h2>
              </div>
            </div>

            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="user" size={15} />
                  <span>نام کاربری</span>
                </span>
                <span className="detail-value" dir="ltr" style={{ textAlign: 'start' }}>
                  {user.userName}
                </span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="badge" size={15} />
                  <span>شماره پرسنلی</span>
                </span>
                <span className="detail-value" dir="ltr" style={{ textAlign: 'start' }}>
                  {user.personnelNumber ?? '—'}
                </span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="star" size={15} />
                  <span>درجه</span>
                </span>
                <span className="detail-value">{user.rank ?? '—'}</span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="check" size={15} />
                  <span>وضعیت حساب</span>
                </span>
                <span className="detail-value">{user.isActive ? 'فعال و قابل ورود' : 'غیرفعال'}</span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="building" size={15} />
                  <span>واحد سازمانی</span>
                </span>
                <span className="detail-value">{user.organizationalUnitName ?? 'بدون واحد'}</span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="briefcase" size={15} />
                  <span>جایگاه شغلی</span>
                </span>
                <span className="detail-value">{user.positionName ?? 'بدون جایگاه'}</span>
              </div>

              <div className="detail-item">
                <span className="detail-label">
                  <Icon name="shield" size={15} />
                  <span>تعداد نقش‌ها</span>
                </span>
                <span className="detail-value">{user.roles?.length ?? 0} نقش</span>
              </div>
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon" aria-hidden="true">
                  <Icon name="shield" size={18} />
                </span>
                <h2>نقش‌های کاربر</h2>
              </div>

              <span className="chip chip-primary">{user.roles?.length ?? 0} نقش</span>
            </div>

            {user.roles?.length ? (
              <div className="grid" style={{ gap: 10 }}>
                {user.roles.map((role) => (
                  <div
                    key={role}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 14px',
                      border: '1px solid var(--outline-variant)',
                      borderRadius: 'var(--shape-lg)',
                      background: 'var(--surface-container-low)',
                    }}
                  >
                    <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                      <span className="form-section-icon" aria-hidden="true">
                        <Icon name="shield" size={17} />
                      </span>
                      <div>
                        <div style={{ fontWeight: 600 }}>{ROLE_LABELS[role] ?? role}</div>
                        {ROLE_DESCRIPTIONS[role] ? (
                          <div className="small muted">{ROLE_DESCRIPTIONS[role]}</div>
                        ) : null}
                      </div>
                    </div>
                    <span className="badge badge-info" dir="ltr">
                      {role}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">هیچ نقشی برای این کاربر ثبت نشده است.</div>
            )}
          </Card>

          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon" aria-hidden="true">
                  <Icon name="star" size={18} />
                </span>
                <h2>مهارت‌های کاربر</h2>
              </div>

              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  setAssignError('')
                  setModalOpen(true)
                }}
              >
                <Icon name="plus" size={16} />
                افزودن مهارت
              </button>
            </div>

            {skillError ? (
              <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
                <Icon name="alert" size={18} />
                <span>{skillError}</span>
              </div>
            ) : null}

            {skillsLoading ? (
              <div className="muted">در حال بارگذاری…</div>
            ) : assignedSkills.length === 0 ? (
              <div className="empty">هیچ مهارتی برای این کاربر ثبت نشده است.</div>
            ) : (
              <div className="grid" style={{ gap: 10 }}>
                {assignedSkills.map((us) => (
                  <div key={us.id} className="skill-row">
                    <span className="skill-row-name">
                      <Icon name="star" size={16} />
                      <span>{us.skillName}</span>
                    </span>

                    <span className="level-meter" aria-label={`سطح ${us.level} از ۵`}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <span key={lvl} className={`level-bar${us.level >= lvl ? ' on' : ''}`} />
                      ))}
                    </span>

                    <span className="level-value">
                      سطح {us.level}
                      {SKILL_LEVEL_LABELS[us.level] ? ` · ${SKILL_LEVEL_LABELS[us.level]}` : ''}
                    </span>

                    <div className="skill-row-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => handleUpdateLevel(us.skillId, Math.max(1, us.level - 1))}
                        disabled={busySkill === us.skillId || us.level <= 1}
                        title="کاهش سطح"
                        aria-label={`کاهش سطح ${us.skillName}`}
                      >
                        <Icon name="minus" size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => handleUpdateLevel(us.skillId, Math.min(5, us.level + 1))}
                        disabled={busySkill === us.skillId || us.level >= 5}
                        title="افزایش سطح"
                        aria-label={`افزایش سطح ${us.skillName}`}
                      >
                        <Icon name="plus" size={16} />
                      </button>
                      <button
                        type="button"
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

        <div className="grid" style={{ gap: 16 }}>
          <Card>
            <div className="card-head">
              <div className="row" style={{ gap: 8 }}>
                <span className="form-section-icon" aria-hidden="true">
                  <Icon name="shield" size={18} />
                </span>
                <h2>در یک نگاه</h2>
              </div>
            </div>

            <div className="grid" style={{ gap: 12 }}>
              <div className="stat" style={{ boxShadow: 'none', background: 'var(--surface-container-low)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="stat-label">نقش‌های فعال</span>
                  <Icon name="shield" size={16} className="field-icon" />
                </div>
                <div className="stat-value">{user.roles?.length ?? 0}</div>
              </div>

              <div className="stat" style={{ boxShadow: 'none', background: 'var(--surface-container-low)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="stat-label">مهارت‌های ثبت‌شده</span>
                  <Icon name="star" size={16} className="field-icon" />
                </div>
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
            saving={assignState.isLoading}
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

      <section
        style={{
          background: 'var(--surface-container-low)',
          border: '1px solid var(--outline-variant)',
          borderRadius: 'var(--shape-lg)',
          padding: '16px 18px',
        }}
      >
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="star" size={18} />
          </span>
          <div>
            <h3>انتخاب تخصص و سطح تسلط</h3>
            <p className="small muted">مهارت موردنظر و میزان تسلط کارشناس را مشخص کنید</p>
          </div>
        </div>

        <Field label="تخصص" icon="star" hint="الزامی">
          <select value={skillId} onChange={(e) => setSkillId(e.target.value)} required>
            <option value="">— انتخاب تخصص</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="سطح تسلط" icon="star" hint="۱ = مقدماتی، ۵ = خبره" style={{ marginBottom: 0 }}>
          <div className="row" style={{ gap: 6, marginBottom: 10 }}>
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

          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="level-meter" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <span key={lvl} className={`level-bar${level >= lvl ? ' on' : ''}`} />
              ))}
            </span>
            <span className="chip chip-primary">
              سطح {level} · {SKILL_LEVEL_LABELS[level]}
            </span>
          </div>
        </Field>
      </section>

      <div className="modal-actions">
        <span className="small muted">سطح انتخاب‌شده: {level}</span>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            <Icon name="plus" size={18} />
            {saving ? 'در حال افزودن…' : 'افزودن مهارت'}
          </button>
        </div>
      </div>
    </form>
  )
}