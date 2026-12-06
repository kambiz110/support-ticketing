import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useGetUserQuery, useGetUserSkillsQuery, useAssignUserSkillMutation, useUpdateUserSkillLevelMutation, useRemoveUserSkillMutation, useGetSkillsQuery } from '../../app/api'
import { Card, Modal, Field, Badge } from '../../components/ui'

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

  const availableSkills = (skills ?? [])
    .filter((s) => !(userSkills ?? []).some((us) => us.SkillId === s.Id))
    .map((s) => ({ id: s.Id, label: s.Name }))

  const assignedSkills = userSkills ?? []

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
    await remove.mutate({ userId: id, skillId })
    refetch()
  }

  const openAssign = () => setModalOpen(true)

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
      <Card title={`${user.FullName} — ${user.UserName}`}>
        <div className="row" style={{ marginBottom: 16 }}>
          <div>
            <div className="stat-label">نام کاربری</div>
            <div className="stat-value" style={{ fontSize: '1rem' }}>{user.UserName}</div>
          </div>
          <div>
            <div className="stat-label">واحد سازمانی</div>
            <div className="small muted">{user.OrganizationalUnitName ?? '—'}</div>
          </div>
          <div>
            <div className="stat-label">وضعیت</div>
            <div>
              <span className={`badge badge-${user.IsActive ? 'success' : 'warning'}`}>
                {user.IsActive ? 'فعال' : 'غیرفعال'}
              </span>
            </div>
          </div>
          <div>
            <div className="stat-label">نقش‌ها</div>
            <div>
              {user.Roles?.length === 0 ? (
                <span className="muted">بدون نقش</span>
              ) : (
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {user.Roles.map((r) => (
                    <Badge key={r} map={{ Role: r }} value={r} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="card-head" style={{ marginBottom: 12 }}>
            <h2>مهارت‌های کاربر</h2>
            <button className="btn btn-soft btn-sm" onClick={openAssign}>افزودن مهارت</button>
          </div>
          {skillsLoading ? (
            <div className="muted">در حال بارگذاری…</div>
          ) : assignedSkills.length === 0 ? (
            <div className="muted">هیچ مهارتIBRARYم.</div>
          ) : (
            <div className="row" style={{ flexDirection: 'column', gap: 8 }}>
              {assignedSkills.map((us) => (
                <div key={us.Id} className="row" style={{ alignItems: 'center', background: 'var(--surface-container-low)', padding: '10px 12px', borderRadius: 8 }}>
                  <Badge map={{ Skill: us.SkillName }} value={us.SkillName} />
                  <div className="row" style={{ gap: 6, marginLeft: 8 }}>
                    {[1,2,3,4,5].map((lvl) => (
                      <span
                        key={lvl}
                        className={`badge ${us.Level >= lvl ? 'success' : 'muted'}`}
                        style={{ cursor: 'default' }}
                      >
                        ●
                      </span>
                    ))}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleUpdateLevel(us.Id, Math.max(1, us.Level - 1))}>−</button>
                    <span className="small">{us.Level}</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleUpdateLevel(us.Id, Math.min(5, us.Level + 1))}>+</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleRemove(us.SkillId)}>حذف</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <div className="card">
        <div className="card-head"><h2>مشاهده کاربر</h2></div>
        <div className="Empty">
          <div className="stat-label">نام کاربری</div>
          <div>{user.UserName}</div>
          <div className="stat-label" style={{ marginTop: 12 }}>نام کامل</div>
          <div>{user.FullName}</div>
          <div className="stat-label" style={{ marginTop: 12 }}>ایمیل</div>
          <div>{user.Email ?? '—'}</div>
          <div className="stat-label" style={{ marginTop: 12 }}>واحد سازمانی</div>
          <div>{user.OrganizationalUnitName ?? '—'}</div>
        </div>
      </div>

      {modalOpen && (
      <Modal title="افزودن مهارت به کاربر" onClose={() => setModalOpen(false)}>
        <AssignForm
          skills={availableSkills}
          userId={id}
          onSave={handleAssign}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
      )}
    </div>
  )
}

function AssignForm({ skills, userId, onSave, onCancel }) {
  const [skillId, setSkillId] = useState('')
  const [level, setLevel] = useState(1)

  const invalid = !skillId
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      userId,
      SkillId: skillId,
      Level: level,
    })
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
          {[1,2,3,4,5].map((lvl) => (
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
