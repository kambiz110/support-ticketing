import { useState } from 'react'
import {
  useGetTeamsQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useDeleteTeamMutation,
  useAddTeamMemberMutation,
  useRemoveTeamMemberMutation,
  useGetUsersQuery,
  useGetSkillsQuery,
} from '../../app/api'
import { Card, Modal, Field, Badge } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'

export default function TeamsPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [selectedTeamId, setSelectedTeamId] = useState(null)

  const { data: teams, isLoading, refetch } = useGetTeamsQuery(includeInactive)
  const { data: usersPage } = useGetUsersQuery({ page: 1, pageSize: 500, isActive: true })
  const { data: skills } = useGetSkillsQuery()
  const create = useCreateTeamMutation()
  const update = useUpdateTeamMutation()
  const remove = useDeleteTeamMutation()
  const addMember = useAddTeamMemberMutation()
  const removeMember = useRemoveTeamMemberMutation()

  const selectedTeam = (teams ?? []).find((t) => t.id === selectedTeamId) ?? null

  const userOptions = (usersPage?.items ?? []).map((u) => ({
    id: u.id,
    label: `${u.userName} — ${u.fullName}`,
  }))
  const skillOptions = (skills ?? []).map((s) => ({ id: s.id, label: s.name }))

  const handleSave = async (request) => {
    if (editing) {
      await update.mutate({ id: editing.id, ...request })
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
  const openMembers = (team) => {
    setSelectedTeamId(team.id)
    setMemberModalOpen(true)
  }
  const handleDelete = async (team) => {
    if (!confirm(`تیم «${team.name}» غیرفعال شود؟`)) return
    await remove.mutate(team.id)
    if (selectedTeamId === team.id) setMemberModalOpen(false)
    refetch()
  }
  const handleRemoveMember = async (member) => {
    if (!confirm('عضویت این کاربر را حذف کنید؟')) return
    await removeMember.mutate({ id: selectedTeamId, memberId: member.id })
    refetch()
  }
  const handleAddMember = async (request) => {
    await addMember.mutate({ id: selectedTeamId, ...request })
    refetch()
  }

  return (
    <div className="grid">
      <Card
        title="تیم‌های تخصصی"
        action={<button className="btn" onClick={openCreate}>ایجاد تیم</button>}
      >
        <div className="row" style={{ marginBottom: 14 }}>
          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              style={{ width: 'auto' }}
            />
            نمایش موارد غیرفعال
          </label>
        </div>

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
                <tr key={t.id}>
                  <td style={{ fontWeight: 500 }}>{t.name}</td>
                  <td className="muted">{t.code}</td>
                  <td className="small">
                    {t.skillIds?.length === 0 ? (
                      <span className="muted">بدون تخصص</span>
                    ) : (
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {t.skillIds.map((sid) => {
                          const skill = (skills ?? []).find((s) => s.id === sid)
                          return skill ? (
                            <Badge key={sid} map={{ Skill: skill.name }} value={skill.name} />
                          ) : null
                        })}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="small">{t.members?.length ?? 0} عضو</span>
                  </td>
                  <td>
                    <span className={`badge badge-${t.isActive ? 'success' : 'warning'}`}>
                      {t.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(t)}>ویرایش</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => openMembers(t)}>اعضا</button>
                      {t.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(t)}>حذف</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {modalOpen && (
        <Modal title={editing ? 'ویرایش تیم' : 'ایجاد تیم'} onClose={() => setModalOpen(false)}>
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            skills={skillOptions}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}

      {memberModalOpen && selectedTeam && (
        <Modal
          title={`اعضا — ${selectedTeam.name}`}
          onClose={() => setMemberModalOpen(false)}
        >
          <MemberForm
            users={userOptions}
            members={selectedTeam.members ?? []}
            onAdd={handleAddMember}
            onRemove={handleRemoveMember}
            onCancel={() => setMemberModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, skills, onSave, onCancel }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [code, setCode] = useState(editing?.code ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [skillIds, setSkillIds] = useState(editing?.skillIds ?? [])
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = !name.trim() || !code.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      skillIds,
      isActive,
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

  const assignedUserIds = members.map((m) => m.userId)
  const availableUsers = users.filter((u) => !assignedUserIds.includes(u.id))

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!userId) return
    await onAdd({ userId, isLeader })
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
            <div key={m.id} className="row" style={{ alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-container-low)', padding: '10px 12px', borderRadius: 8 }}>
              <span>
                {m.userFullName}
                {m.isLeader ? <span className="badge badge-primary" style={{ marginLeft: 8 }}>سرپرست</span> : null}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRemove(m)}>حذف</button>
            </div>
          ))
        )}
      </div>
    </form>
  )
}
