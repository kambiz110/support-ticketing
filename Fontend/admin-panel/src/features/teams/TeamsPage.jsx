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
import { Card, Modal, Field } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'

export default function TeamsPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [selectedTeamId, setSelectedTeamId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyMemberId, setBusyMemberId] = useState(null)

  const { data: teams, isLoading, refetch } = useGetTeamsQuery(includeInactive)
  const { data: usersPage } = useGetUsersQuery({ page: 1, pageSize: 500, isActive: true })
  const { data: skills } = useGetSkillsQuery()
  const [create] = useCreateTeamMutation()
  const [update] = useUpdateTeamMutation()
  const [remove] = useDeleteTeamMutation()
  const [addMember, addMemberState] = useAddTeamMemberMutation()
  const [removeMember] = useRemoveTeamMemberMutation()

  const selectedTeam = (teams ?? []).find((t) => t.id === selectedTeamId) ?? null

  const userOptions = (usersPage?.items ?? []).map((u) => ({
    id: u.id,
    label: `${u.userName} — ${u.fullName}`,
  }))
  const skillOptions = (skills ?? []).map((s) => ({ id: s.id, label: s.name }))

  const handleSave = async (request) => {
    setSaving(true)
    try {
      if (editing) {
        await update({ id: editing.id, ...request }).unwrap()
      } else {
        await create(request).unwrap()
      }
      setModalOpen(false)
      setEditing(null)
      refetch()
    } finally {
      setSaving(false)
    }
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
    await remove(team.id).unwrap()
    if (selectedTeamId === team.id) setMemberModalOpen(false)
    refetch()
  }
  const handleRemoveMember = async (member) => {
    if (!confirm('عضویت این کاربر را حذف کنید؟')) return
    setBusyMemberId(member.id)
    try {
      await removeMember({ id: selectedTeamId, memberId: member.id }).unwrap()
      refetch()
    } finally {
      setBusyMemberId(null)
    }
  }
  const handleAddMember = async (request) => {
    await addMember({ id: selectedTeamId, ...request }).unwrap()
    refetch()
  }

  return (
    <div className="grid">
      <div className="page-head">
        <div>
          <h1>تیم‌های تخصصی</h1>
          <p className="subtitle">مدیریت گروه‌های تخصصی، تخصص‌های مرتبط، سرپرستان و اعضای هر تیم</p>
        </div>
        <div className="row">
          {Array.isArray(teams) ? (
            <span className="chip chip-primary">
              <Icon name="building" size={15} />
              <span>{teams.length} تیم</span>
            </span>
          ) : null}
          <button type="button" className="btn" onClick={openCreate}>
            <Icon name="plus" size={18} />
            ایجاد تیم
          </button>
        </div>
      </div>

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="building" size={18} />
            </span>
            <h2>فهرست تیم‌های تخصصی</h2>
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>نمایش موارد غیرفعال</span>
          </label>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نام تیم</th>
                <th>کد</th>
                <th>تخصص‌ها</th>
                <th>اعضا</th>
                <th>وضعیت</th>
                <th style={{ textAlign: 'end' }}>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="muted">
                    در حال بارگذاری…
                  </td>
                </tr>
              ) : teams?.length === 0 ? (
                <tr>
                  <td colSpan="6" className="muted">
                    هیچ تیمی در دسترس نیست.
                  </td>
                </tr>
              ) : (
                teams?.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{t.name}</div>
                      {t.description ? <div className="small muted wrap">{t.description}</div> : null}
                    </td>
                    <td>
                      <span className="chip chip-muted" dir="ltr">
                        <code className="small">{t.code}</code>
                      </span>
                    </td>
                    <td className="small">
                      {t.skillIds?.length === 0 ? (
                        <span className="muted">بدون تخصص</span>
                      ) : (
                        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          {t.skillIds.map((sid) => {
                            const skill = (skills ?? []).find((s) => s.id === sid)
                            return skill ? (
                              <span key={sid} className="chip chip-tertiary">
                                <Icon name="star" size={13} />
                                <span>{skill.name}</span>
                              </span>
                            ) : null
                          })}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="chip chip-primary">
                        <Icon name="user" size={14} />
                        <span>{t.members?.length ?? 0} عضو</span>
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${t.isActive ? 'success' : 'warning'}`}>
                        {t.isActive ? 'فعال' : 'غیرفعال'}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => openEdit(t)}
                          title="ویرایش تیم"
                          aria-label={`ویرایش ${t.name}`}
                        >
                          <Icon name="edit" size={17} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => openMembers(t)}
                        >
                          <Icon name="user" size={15} />
                          اعضا
                        </button>
                        {t.isActive && (
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm icon-btn-danger"
                            onClick={() => handleDelete(t)}
                            title="غیرفعال‌سازی تیم"
                            aria-label={`غیرفعال‌سازی ${t.name}`}
                          >
                            <Icon name="trash" size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {modalOpen && (
        <Modal
          title={editing ? 'ویرایش تیم' : 'ایجاد تیم'}
          subtitle={editing ? `ویرایش مشخصات و تخصص‌های «${editing.name}»` : 'یک گروه تخصصی جدید تعریف کنید.'}
          icon={editing ? 'edit' : 'building'}
          onClose={() => setModalOpen(false)}
        >
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            skills={skillOptions}
            saving={saving}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}

      {memberModalOpen && selectedTeam && (
        <Modal
          title={`اعضا — ${selectedTeam.name}`}
          subtitle={`کد تیم: ${selectedTeam.code} · مدیریت اعضای تیم و تعیین سرپرست`}
          icon="user"
          onClose={() => setMemberModalOpen(false)}
        >
          <MemberForm
            users={userOptions}
            members={selectedTeam.members ?? []}
            adding={addMemberState.isLoading}
            busyMemberId={busyMemberId}
            onAdd={handleAddMember}
            onRemove={handleRemoveMember}
            onCancel={() => setMemberModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, skills, saving, onSave, onCancel }) {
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

  const sectionCardStyle = {
    background: 'var(--surface-container-low)',
    border: '1px solid var(--outline-variant)',
    borderRadius: 'var(--shape-lg)',
    padding: '16px 18px',
    marginBottom: 16,
  }

  return (
    <form onSubmit={submit}>
      <section style={sectionCardStyle}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="building" size={18} />
          </span>
          <div>
            <h3>مشخصات تیم</h3>
            <p className="small muted">نام، کد یکتا و شرح فعالیت گروه تخصصی</p>
          </div>
        </div>

        <div className="form-grid">
          <Field label="نام تیم" icon="building" hint="الزامی">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً تیم پشتیبانی سخت‌افزار"
              required
            />
          </Field>

          <Field label="کد تیم" icon="badge" hint="الزامی (مثلاً T-HW)">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="T-HW"
              dir="ltr"
              required
              maxLength={30}
            />
          </Field>

          <Field label="توضیحات" icon="briefcase" className="span-2" style={{ marginBottom: 0 }}>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="توضیح کوتاه درباره حوزه مسئولیت تیم (اختیاری)"
            />
          </Field>
        </div>
      </section>

      <section style={{ ...sectionCardStyle, marginBottom: 0 }}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="star" size={18} />
          </span>
          <div>
            <h3>تخصص‌های تیم</h3>
            <p className="small muted">مهارت‌ها و حوزه‌های تخصصی مرتبط با این تیم را انتخاب کنید</p>
          </div>
        </div>

        <MultiSelect label="تخصص‌های تیم" options={skills} value={skillIds} onChange={setSkillIds} />
      </section>

      <div className="modal-actions">
        <label className="switch">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span>فعال</span>
        </label>

        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            <Icon name={editing ? 'check' : 'plus'} size={18} />
            {saving ? 'در حال ذخیره…' : 'ذخیره'}
          </button>
        </div>
      </div>
    </form>
  )
}

function MemberForm({ users, members, adding, busyMemberId, onAdd, onRemove, onCancel }) {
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
    <div>
      <section
        style={{
          background: 'var(--surface-container-low)',
          border: '1px solid var(--outline-variant)',
          borderRadius: 'var(--shape-lg)',
          padding: '16px 18px',
          marginBottom: 16,
        }}
      >
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="plus" size={18} />
          </span>
          <div>
            <h3>افزودن عضو جدید</h3>
            <p className="small muted">کاربر موردنظر را انتخاب و در صورت نیاز نقش سرپرست را فعال کنید</p>
          </div>
        </div>

        <form onSubmit={handleAdd}>
          <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
            <Field label="انتخاب کاربر" icon="user" style={{ flex: 1, marginBottom: 0 }}>
              <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
                <option value="">— انتخاب کاربر</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </Field>

            <label className="switch" style={{ minHeight: 40 }}>
              <input type="checkbox" checked={isLeader} onChange={(e) => setIsLeader(e.target.checked)} />
              <span className="switch-track" aria-hidden="true" />
              <span>سرپرست</span>
            </label>

            <button type="submit" className="btn btn-soft" disabled={!userId || adding}>
              <Icon name="plus" size={16} />
              {adding ? 'در حال افزودن…' : 'افزودن عضو'}
            </button>
          </div>
        </form>
      </section>

      <section
        style={{
          background: 'var(--surface-container-low)',
          border: '1px solid var(--outline-variant)',
          borderRadius: 'var(--shape-lg)',
          padding: '16px 18px',
        }}
      >
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="user" size={18} />
            </span>
            <h3 style={{ margin: 0 }}>اعضای تیم</h3>
          </div>
          <span className="chip chip-primary">{members.length} عضو</span>
        </div>

        {members.length === 0 ? (
          <div className="empty">هیچ عضوی در این تیم نیست.</div>
        ) : (
          <div className="grid" style={{ gap: 8 }}>
            {members.map((m) => (
              <div
                key={m.id}
                className="row"
                style={{
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--surface-container-lowest)',
                  border: '1px solid var(--outline-variant)',
                  padding: '10px 12px',
                  borderRadius: 'var(--shape-md)',
                }}
              >
                <div className="user-cell">
                  <span className="avatar avatar-sm" aria-hidden="true">
                    {initialsOf(m.userFullName)}
                  </span>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="user-cell-name">{m.userFullName}</span>
                    {m.isLeader ? <span className="badge badge-primary">سرپرست</span> : null}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busyMemberId === m.id}
                  onClick={() => onRemove(m)}
                >
                  <Icon name="trash" size={15} />
                  حذف
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          بستن
        </button>
      </div>
    </div>
  )
}