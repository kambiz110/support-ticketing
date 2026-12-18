import { useState } from 'react'
import {
  useGetSkillsQuery,
  useCreateSkillMutation,
  useUpdateSkillMutation,
  useDeleteSkillMutation,
  useGetUsersQuery,
  useAssignUserSkillMutation,
  useRemoveUserSkillMutation,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'

export default function SkillsPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selectedSkillId, setSelectedSkillId] = useState(null)
  const [busyUserId, setBusyUserId] = useState(null)

  const { data: skills, isLoading, refetch } = useGetSkillsQuery(includeInactive)
  const [create] = useCreateSkillMutation()
  const [update] = useUpdateSkillMutation()
  const [remove] = useDeleteSkillMutation()
  const [assignUserSkill, { isLoading: assigning }] = useAssignUserSkillMutation()
  const [removeUserSkill] = useRemoveUserSkillMutation()

  const { data: membersPage, isLoading: membersLoading, refetch: refetchMembers } = useGetUsersQuery(
    { skillId: selectedSkillId, page: 1, pageSize: 500, isActive: true },
    { skip: !selectedSkillId },
  )
  const { data: allUsersPage } = useGetUsersQuery(
    { page: 1, pageSize: 500, isActive: true },
    { skip: !selectedSkillId },
  )

  const members = membersPage?.items ?? []
  const memberIds = new Set(members.map((u) => u.id))
  const availableUsers = (allUsersPage?.items ?? []).filter((u) => !memberIds.has(u.id))

  const closeMemberModal = () => setSelectedSkillId(null)

  const handleAddMember = async (userId) => {
    setBusyUserId(userId)
    try {
      await assignUserSkill({ userId, skillId: selectedSkillId, level: 1 }).unwrap()
      refetchMembers()
    } finally {
      setBusyUserId(null)
    }
  }

  const handleRemoveMember = async (user) => {
    if (!confirm(`تخصص «${skills?.find((s) => s.id === selectedSkillId)?.name ?? ''}» از ${user.fullName} برداشته شود؟`))
      return
    setBusyUserId(user.id)
    try {
      await removeUserSkill({ userId: user.id, skillId: selectedSkillId }).unwrap()
      refetchMembers()
    } finally {
      setBusyUserId(null)
    }
  }

  const handleSave = async (request) => {
    if (editing) {
      await update({ id: editing.id, ...request })
    } else {
      await create(request)
    }
    setModalOpen(false)
    setEditing(null)
    refetch()
  }

  const openCreate = () => {
    setEditing(null)
    setModalOpen(true)
  }
  const openEdit = (skill) => {
    setEditing(skill)
    setModalOpen(true)
  }
  const handleDelete = async (skill) => {
    if (!confirm(`تخصص «${skill.name}» غیرفعال شود؟`)) return
    await remove(skill.id)
    refetch()
  }

  return (
    <div className="grid">
      <Card
        title="تخصص‌ها"
        action={<button className="btn" onClick={openCreate}>ایجاد تخصص</button>}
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
                <th>توضیحات</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="4" className="muted">در حال بارگذاری…</td></tr>
              ) : skills?.length === 0 ? (
                <tr><td colSpan="4" className="muted">هیچ تخصصی در دسترس نیست.</td></tr>
              ) : skills?.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 500 }}>{s.name}</td>
                  <td className="small wrap">{s.description ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${s.isActive ? 'success' : 'warning'}`}>
                      {s.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(s)}>ویرایش</button>
                      <button className="btn btn-soft btn-sm" onClick={() => setSelectedSkillId(s.id)}>مدیریت اعضاء</button>
                      {s.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(s)}>حذف</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* مدیریت اعضاء یک تخصص */}
      {selectedSkillId && (
        <Modal
          title={`اعضای تخصص — ${skills?.find((s) => s.id === selectedSkillId)?.name}`}
          icon="star"
          onClose={closeMemberModal}
        >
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
                <p className="small muted">کاربر فعال موردنظر را برای این تخصص انتخاب کنید</p>
              </div>
            </div>

            <div className="row" style={{ alignItems: 'flex-end', gap: 10, marginBottom: 16 }}>
              <Field label="انتخاب کاربر" icon="user" style={{ flex: 1, marginBottom: 0 }}>
                <select
                  value=""
                  onChange={(e) => {
                    const userId = e.target.value
                    if (userId) {
                      handleAddMember(userId)
                      e.target.value = ''
                    }
                  }}
                >
                  <option value="">— انتخاب کاربر —</option>
                  {availableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} — {u.userName}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="button" className="btn btn-soft" disabled={assigning}>
                <Icon name="plus" size={16} />
                {assigning ? 'در حال افزودن…' : 'افزودن'}
              </button>
            </div>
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
                <h3 style={{ margin: 0 }}>اعضای فعلی تخصص</h3>
              </div>
              <span className="chip chip-primary">{members.length} عضو</span>
            </div>

            {membersLoading ? (
              <div className="muted">در حال بارگذاری…</div>
            ) : members.length === 0 ? (
              <div className="empty">هیچ کاربری این تخصص را ندارد.</div>
            ) : (
              <div className="grid" style={{ gap: 8 }}>
                {members.map((u) => (
                  <div
                    key={u.id}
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
                        {initialsOf(u.fullName)}
                      </span>
                      <div>
                        <div className="user-cell-name">{u.fullName}</div>
                        <div className="small muted" dir="ltr" style={{ textAlign: 'start' }}>
                          {u.userName}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyUserId === u.id}
                      onClick={() => handleRemoveMember(u)}
                    >
                      <Icon name="trash" size={15} />
                      حذف از تخصص
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={closeMemberModal}>
              بستن
            </button>
          </div>
        </Modal>
      )}

      {modalOpen && (
        <Modal
          title={editing ? 'ویرایش تخصص' : 'ایجاد تخصص'}
          onClose={() => setModalOpen(false)}
        >
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, onSave, onCancel }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = !name.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({ name: name.trim(), description: description.trim() || null, isActive })
  }

  return (
    <form onSubmit={submit}>
      <Field label="نام تخصص" hint="الزامی">
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="توضیحات">
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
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
