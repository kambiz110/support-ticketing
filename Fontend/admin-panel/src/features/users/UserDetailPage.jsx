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
import { Card, Modal, Field } from '../../components/ui'
import { ROLE_LABELS } from '../../lib/statusMaps'

export default function UserDetailPage() {
  const { id } = useParams()
  const [modalOpen, setModalOpen] = useState(false)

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

  const handleAssign = async (request) => {
    await assign.mutate({ userId: id, ...request })
    setModalOpen(false)
    refetch()
  }

  const handleUpdateLevel = async (skillId, level) => {
    await updateLevel.mutate({ userId: id, skillId, level })
    refetch()
  }

  const handleRemove = async (skillId) => {
    if (!confirm('این مهارت از کاربر حذف شود؟')) return
    await remove.mutate({ userId: id, skillId })
    refetch()
  }

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
      <Card title={`${user.fullName} — ${user.userName}`}>
        <div className="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <div className="stat-label">نام کاربری</div>
            <div className="stat-value" style={{ fontSize: '1rem' }}>{user.userName}</div>
          </div>
          <div>
            <div className="stat-label">واحد سازمانی</div>
            <div className="small muted">{user.organizationalUnitName ?? '—'}</div>
          </div>
          <div>
            <div className="stat-label">جایگاه شغلی</div>
            <div className="small muted">{user.positionName ?? '—'}</div>
          </div>
          <div>
            <div className="stat-label">وضعیت</div>
            <div>
              <span className={`badge badge-${user.isActive ? 'success' : 'warning'}`}>
                {user.isActive ? 'فعال' : 'غیرفعال'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="card-head" style={{ marginBottom: 12 }}>
            <h2>نقش‌ها و دسترسی‌ها</h2>
            <Link className="btn btn-ghost btn-sm" to="/users">مدیریت در فهرست کاربران</Link>
          </div>
          {user.roles?.length === 0 ? (
            <span className="muted">بدون نقش</span>
          ) : (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {user.roles?.map((role) => (
                <span key={role} className="badge badge-info">{ROLE_LABELS[role] ?? role}</span>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="card-head" style={{ marginBottom: 12 }}>
            <h2>مهارت‌های کاربر</h2>
            <button className="btn btn-soft btn-sm" onClick={() => setModalOpen(true)}>افزودن مهارت</button>
          </div>
          {skillsLoading ? (
            <div className="muted">در حال بارگذاری…</div>
          ) : assignedSkills.length === 0 ? (
            <div className="muted">هیچ مهارتی برای این کاربر ثبت نشده است.</div>
          ) : (
            <div className="row" style={{ flexDirection: 'column', gap: 8 }}>
              {assignedSkills.map((us) => (
                <div
                  key={us.id}
                  className="row"
                  style={{
                    alignItems: 'center',
                    background: 'var(--surface-container-low)',
                    padding: '10px 12px',
                    borderRadius: 8,
                  }}
                >
                  <span className="badge badge-info">{us.skillName}</span>
                  <div className="row" style={{ gap: 6, marginLeft: 8 }}>
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <span
                        key={lvl}
                        className={`badge ${us.level >= lvl ? 'success' : 'muted'}`}
                        style={{ cursor: 'default' }}
                      >
                        ●
                      </span>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleUpdateLevel(us.skillId, Math.max(1, us.level - 1))}
                    >
                      −
                    </button>
                    <span className="small">{us.level}</span>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleUpdateLevel(us.skillId, Math.min(5, us.level + 1))}
                    >
                      +
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleRemove(us.skillId)}>حذف</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <div className="card">
        <div className="card-head"><h2>مشاهده کاربر</h2></div>
        <div className="stat-label">نام کاربری</div>
        <div>{user.userName}</div>
        <div className="stat-label" style={{ marginTop: 12 }}>نام کامل</div>
        <div>{user.fullName}</div>
        <div className="stat-label" style={{ marginTop: 12 }}>ایمیل</div>
        <div>{user.email ?? '—'}</div>
        <div className="stat-label" style={{ marginTop: 12 }}>واحد سازمانی</div>
        <div>{user.organizationalUnitName ?? '—'}</div>
        <div className="stat-label" style={{ marginTop: 12 }}>جایگاه شغلی</div>
        <div>{user.positionName ?? '—'}</div>
      </div>

      {modalOpen && (
        <Modal title="افزودن مهارت به کاربر" onClose={() => setModalOpen(false)}>
          <AssignForm
            skills={availableSkills}
            onSave={handleAssign}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function AssignForm({ skills, onSave, onCancel }) {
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
      <Field label="تخصص" hint="الزامی">
        <select value={skillId} onChange={(e) => setSkillId(e.target.value)} required>
          <option value="">— انتخاب تخصص</option>
          {skills.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </Field>
      <Field label="سطح تسلط">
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
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
        <button type="submit" className="btn" disabled={invalid}>افزودن</button>
      </div>
    </form>
  )
}
