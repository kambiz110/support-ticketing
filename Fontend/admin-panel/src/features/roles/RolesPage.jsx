import { useState } from 'react'
import {
  useGetRolesQuery,
  useGetUsersQuery,
  useAddRoleMemberMutation,
  useRemoveRoleMemberMutation,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/statusMaps'

export default function RolesPage() {
  const [selectedRole, setSelectedRole] = useState(null)
  const [busyUserId, setBusyUserId] = useState(null)

  const { data: roles, isLoading, refetch } = useGetRolesQuery()
  const { data: membersPage, isLoading: membersLoading, refetch: refetchMembers } = useGetUsersQuery(
    { role: selectedRole ?? undefined, page: 1, pageSize: 500 },
    { skip: !selectedRole },
  )
  const { data: usersPage } = useGetUsersQuery(
    { page: 1, pageSize: 500, isActive: true },
    { skip: !selectedRole },
  )
  const [addMember, addState] = useAddRoleMemberMutation()
  const [removeMember] = useRemoveRoleMemberMutation()

  const members = membersPage?.items ?? []
  const memberIds = new Set(members.map((u) => u.id))
  const availableUsers = (usersPage?.items ?? []).filter((u) => !memberIds.has(u.id))

  const closeModal = () => setSelectedRole(null)

  const handleAdd = async (userId) => {
    setBusyUserId(userId)
    try {
      await addMember({ role: selectedRole, userId }).unwrap()
      refetch()
      refetchMembers()
    } finally {
      setBusyUserId(null)
    }
  }

  const handleRemove = async (user) => {
    if (!confirm(`نقش «${ROLE_LABELS[selectedRole] ?? selectedRole}» از ${user.fullName} گرفته شود؟`)) return
    setBusyUserId(user.id)
    try {
      await removeMember({ role: selectedRole, userId: user.id }).unwrap()
      refetch()
      refetchMembers()
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="grid">
      <div className="page-head">
        <div>
          <h1>نقش‌ها و سطوح دسترسی</h1>
          <p className="subtitle">مدیریت اعضای هر نقش و بررسی سطح دسترسی تعریف‌شده در سیاست‌های امنیتی</p>
        </div>
        {Array.isArray(roles) ? (
          <span className="chip chip-primary">
            <Icon name="shield" size={15} />
            <span>{roles.length} نقش فعال</span>
          </span>
        ) : null}
      </div>

      <Card>
        <div className="card-head">
          <div className="row" style={{ gap: 8 }}>
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="shield" size={18} />
            </span>
            <h2>فهرست نقش‌های سامانه</h2>
          </div>
        </div>

        <p className="small muted" style={{ marginBottom: 16 }}>
          نقش‌های سامانه ثابت‌اند و سطح دسترسی هر نقش در سیاست‌های امنیتی تعریف شده است. از این بخش می‌توانید
          اعضای هر نقش را مشاهده، اضافه یا حذف کنید.
        </p>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نقش</th>
                <th>شناسه</th>
                <th>سطح دسترسی</th>
                <th>تعداد اعضا</th>
                <th style={{ textAlign: 'end' }}>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="muted">
                    در حال بارگذاری…
                  </td>
                </tr>
              ) : roles?.length === 0 ? (
                <tr>
                  <td colSpan="5" className="muted">
                    نقشی یافت نشد.
                  </td>
                </tr>
              ) : (
                roles?.map((role) => (
                  <tr key={role.name}>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <span className="form-section-icon" aria-hidden="true">
                          <Icon name="shield" size={16} />
                        </span>
                        <span style={{ fontWeight: 600 }}>{ROLE_LABELS[role.name] ?? role.name}</span>
                      </div>
                    </td>
                    <td>
                      <span className="chip chip-muted" dir="ltr">
                        <code className="small">{role.name}</code>
                      </span>
                    </td>
                    <td className="small muted wrap" style={{ maxWidth: 380 }}>
                      {ROLE_DESCRIPTIONS[role.name] ?? '—'}
                    </td>
                    <td>
                      <span className="chip chip-tertiary">
                        <Icon name="user" size={14} />
                        <span>{role.memberCount} نفر</span>
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => setSelectedRole(role.name)}
                        >
                          <Icon name="edit" size={15} />
                          مدیریت اعضا
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedRole && (
        <Modal
          title={`اعضای نقش — ${ROLE_LABELS[selectedRole] ?? selectedRole}`}
          subtitle={ROLE_DESCRIPTIONS[selectedRole] ?? `شناسه نقش: ${selectedRole}`}
          icon="shield"
          onClose={closeModal}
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
                <p className="small muted">کاربر فعال موردنظر را برای اختصاص این نقش انتخاب کنید</p>
              </div>
            </div>

            <AddMemberForm
              users={availableUsers}
              adding={addState.isLoading}
              onAdd={handleAdd}
            />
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
                <h3 style={{ margin: 0 }}>اعضای فعلی نقش</h3>
              </div>
              <span className="chip chip-primary">{members.length} عضو</span>
            </div>

            {membersLoading ? (
              <div className="muted">در حال بارگذاری…</div>
            ) : members.length === 0 ? (
              <div className="empty">هیچ کاربری این نقش را ندارد.</div>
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
                      onClick={() => handleRemove(u)}
                    >
                      <Icon name="trash" size={15} />
                      حذف از نقش
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={closeModal}>
              بستن
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function AddMemberForm({ users, adding, onAdd }) {
  const [userId, setUserId] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!userId) return
    await onAdd(userId)
    setUserId('')
  }

  return (
    <form onSubmit={submit}>
      <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
        <Field label="انتخاب کاربر" icon="user" style={{ flex: 1, marginBottom: 0 }}>
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">— انتخاب کاربر</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} — {u.userName}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn btn-soft" disabled={!userId || adding}>
          <Icon name="plus" size={16} />
          {adding ? 'در حال افزودن…' : 'افزودن'}
        </button>
      </div>
    </form>
  )
}