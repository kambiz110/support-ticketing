import { useState } from 'react'
import { useGetTeamsQuery, useCreateTeamMutation, useUpdateTeamMutation, useAddTeamMemberMutation, useRemoveTeamMemberMutation, useGetUsersQuery, useGetSkillsQuery } from '../../app/api'
import { Card, Modal, Field, Badge } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'

export default function TeamsPage() {
  const [includeInactive] = useState(false)
  const [, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [, setMemberModalOpen] = useState(false)
  const [selectedTeam, setSelectedTeam] = useState(null)

  const { data: teams, isLoading, refetch } = useGetTeamsQuery(includeInactive)
  const { data: users } = useGetUsersQuery({})
  const { data: skills } = useGetSkillsQuery()
  const create = useCreateTeamMutation()
  const update = useUpdateTeamMutation()
  const addMember = useAddTeamMemberMutation()
  const removeMember = useRemoveTeamMemberMutation()

  const userOptions = (users ?? []).map((u) => ({ id: u.Id, label: `${u.UserName} — ${u.FullName}` }))
  const skillOptions = (skills ?? []).map((s) => ({ id: s.Id, label: s.Name }))

  const handleSave = async (request) => {
    if (editing) {
      await update.mutate({ id: editing.Id, ...request })
    } else {
      await create.mutate(request)
    }
    setModalOpen(false)
    setEditing(null)
    refetch()
  }

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }
  const openEdit = (team) => {
    setEditing(team)
    setModalOpen(true)
  }
  const openAddMember = (team) => {
    setSelectedTeam(team)
    setMemberModalOpen(true)
  }
  const openRemoveMember = (teamId, member) => {
    if (!confirm('عضویت این کاربر را حذف کنید؟')) return
    removeMember.mutate({ id: teamId, memberId: member.Id })
    refetch()
  }

  const handleAddMember = async (request) => {
    await addMember.mutate({ id: selectedTeam.Id, ...request })
    setMemberModalOpen(false)
    refetch()
  }

  return (
    <div className="grid">
      <Card title="تیم‌های تخصصی" action={<button className="btn" onClick={openCreate}>ایجاد تیم</button>}>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نام</th>
                <th>کد</th>
                <th>تخصص‌ها</th>
                <th>اعضا</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="6" className="muted">در حال بارگذاری…</td></tr>
              ) : teams?.length === 0 ? (
                <tr><td colSpan="6" className="muted">هیچ تیمی در دسترس نیست.</td></tr>
              ) : teams?.map((t) => (
                <tr key={t.Id}>
                  <td style={{ fontWeight: 500 }}>{t.Name}</td>
                  <td className="muted">{t.Code}</td>
                  <td className="small mute">
                    {t.SkillIds?.length === 0 ? (
                      <span className="muted">بدون تخصص</span>
                    ) : (
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {t.SkillIds.map((sid) => {
                          const skill = (skills ?? []).find((s) => s.Id === sid)
                          return skill ? (
                            <Badge key={sid} map={{ Skill: skill.Name }} value={skill.Name} />
                          ) : null
                        })}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="small">{t.Members?.length ?? 0} عضو</span>
                  </td>
                  <td>
                    <span className={`badge badge-${t.IsActive ? 'success' : 'warning'}`}>
                      {t.IsActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(t)}>ویرایش</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => openAddMember(t)}>اعضا</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal title={editing ? 'ویرایش تیم' : 'ایجاد تیم'} onClose={() => setModalOpen(false)}>
        <SaveForm editing={editing} skills={skillOptions} onSave={handleSave} onCancel={() => setModalOpen(false)} />
      </Modal>

      <Modal title={`اعضا — ${selectedTeam?.Name ?? 'تیم'}`} onClose={() => setMemberModalOpen(false)}>
        <MemberForm
          users={userOptions}
          members={selectedTeam?.Members ?? []}
          onAdd={handleAddMember}
          onRemove={(m) => openRemoveMember(selectedTeam.Id, m)}
          onCancel={() => setMemberModalOpen(false)}
        />
      </Modal>
    </div>
  )
}

function SaveForm({ editing, skills, onSave, onCancel }) {
  const [name, setName] = useState(editing?.Name ?? '')
  const [code, setCode] = useState(editing?.Code ?? '')
  const [description, setDescription] = useState(editing?.Description ?? '')
  const [skillIds, setSkillIds] = useState(editing?.SkillIds ?? [])
  const [isActive, setIsActive] = useState(editing?.IsActive ?? true)

  const invalid = !name.trim() || !code.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      Name: name.trim(),
      Code: code.trim().toUpperCase(),
      Description: description.trim() || undefined,
      SkillIds: skillIds,
      IsActive: isActive,
    })
  }

  return (
    <form onSubmit={submit}>
      <Field label="نام تیم" hint="الزامی">
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="کد تیم" hint="الزامی (مثلاً T-HW)">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={30} />
      </Field>
      <Field label="توضیحات">
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <MultiSelect label="تخصص‌های تیم" options={skills} value={skillIds} onChange={setSkillIds} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          فعال
        </label>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
          <button type="submit" className="btn" disabled={invalid}>ذخیره</button>
        </div>
      </div>
    </form>
  )
}

function MemberForm({ users, members, onAdd, onRemove, onCancel }) {
  const [userId, setUserId] = useState('')
  const [isLeader, setIsLeader] = useState(false)

  const assignedUserIds = members.map((m) => m.UserId)
  const availableUsers = users.filter((u) => !assignedUserIds.includes(u.id))

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!userId) return
    await onAdd({ UserId: userId, IsLeader: isLeader })
    setUserId('')
    setIsLeader(false)
  }

  return (
    <form onSubmit={handleAdd}>
      <div className="row" style={{ marginBottom: 16 }}>
        <Field label="اضافه کردن عضو">
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">— انتخاب کاربر</option>
            {availableUsers.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </select>
        </Field>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={isLeader} onChange={(e) => setIsLeader(e.target.checked)} />
          سرپرست
        </label>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button type="submit" className="btn btn-soft">افزودن عضو</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>بستن</button>
      </div>

      <div className="row" style={{ marginTop: 20, flexDirection: 'column', gap: 8 }}>
        <div className="stat-label" style={{ marginBottom: 8 }}>اعضا ({members.length})</div>
        {members.length === 0 ? (
          <div className="muted">هیچ عضوی در این تیم نیست.</div>
        ) : (
          members.map((m) => (
            <div key={m.Id} className="row" style={{ alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-container-low)', padding: '10px 12px', borderRadius: 8 }}>
              <span>{m.UserFullName}</span>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => onRemove(m)}>حذف</button>
              </div>
            </div>
          ))
        )}
      </div>
    </form>
  )
}
