import { useState } from 'react'
import {
  useGetRolesQuery,
  useGetUsersQuery,
  useAddRoleMemberMutation,
  useRemoveRoleMemberMutation,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/statusMaps'

export default function RolesPage() {
  const [selectedRole, setSelectedRole] = useState(null)

  const { data: roles, isLoading, refetch } = useGetRolesQuery()
  const { data: membersPage, isLoading: membersLoading, refetch: refetchMembers } = useGetUsersQuery(
    { role: selectedRole ?? undefined, page: 1, pageSize: 500 },
    { skip: !selectedRole },
  )
  const { data: usersPage } = useGetUsersQuery(
    { page: 1, pageSize: 500, isActive: true },
    { skip: !selectedRole },
  )
  const addMember = useAddRoleMemberMutation()
  const removeMember = useRemoveRoleMemberMutation()

  const members = membersPage?.items ?? []
  const memberIds = new Set(members.map((u) => u.id))
  const availableUsers = (usersPage?.items ?? []).filter((u) => !memberIds.has(u.id))

  const closeModal = () => setSelectedRole(null)

  const handleAdd = async (userId) => {
    await addMember.mutate({ role: selectedRole, userId })
    refetch()
    refetchMembers()
  }

  const handleRemove = async (user) => {
    if (!confirm(`نقش «${ROLE_LABELS[selectedRole] ?? selectedRole}» از ${user.fullName} گرفته شود؟`)) return
    await removeMember.mutate({ role: selectedRole, userId: user.id })
    refetch()
    refetchMembers()
  }

  return (
    <div className="grid">
      <Card title="نقش‌ها و سطوح دسترسی">
        <p className="small muted" style={{ marginBottom: 16 }}>
          نقش‌های سامانه ثابت‌اند و سطح دسترسی هر نقش در سیاست‌های امنیتی تعریف شده است.
          از این صفحه می‌توانید اعضای هر نقش را ببینید، اضافه یا حذف کنید.
        </p>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نقش</th>
                <th>شناسه</th>
                <th>سطح دسترسی</th>
                <th>تعداد اعضا</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="5" className="muted">در حال بارگذاری…</td></tr>
              ) : roles?.length === 0 ? (
                <tr><td colSpan="5" className="muted">نقشی یافت نشد.</td></tr>
              ) : roles?.map((role) => (
                <tr key={role.name}>
                  <td style={{ fontWeight: 500 }}>{ROLE_LABELS[role.name] ?? role.name}</td>
                  <td><code className="small">{role.name}</code></td>
                  <td className="small muted">{ROLE_DESCRIPTIONS[role.name] ?? '—'}</td>
                  <td>{role.memberCount} نفر</td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => setSelectedRole(role.name)}>
                      مدیریت اعضا
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedRole && (
        <Modal
          title={`اعضای نقش — ${ROLE_LABELS[selectedRole] ?? selectedRole}`}
          onClose={closeModal}
        >
          <AddMemberForm users={availableUsers} onAdd={handleAdd} onCancel={closeModal} />

          <div className="row" style={{ marginTop: 20, flexDirection: 'column', gap: 8 }}>
            <div className="stat-label" style={{ marginBottom: 8 }}>اعضا ({members.length})</div>
            {membersLoading ? (
              <div className="muted">در حال بارگذاری…</div>
            ) : members.length === 0 ? (
              <div className="muted">هیچ کاربری این نقش را ندارد.</div>
            ) : (
              members.map((u) => (
                <div
                  key={u.id}
                  className="row"
                  style={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'var(--surface-container-low)',
                    padding: '10px 12px',
                    borderRadius: 8,
                  }}
                >
                  <span>{u.fullName} <span className="small muted">({u.userName})</span></span>
                  <button className="btn btn-danger btn-sm" onClick={() => handleRemove(u)}>حذف از نقش</button>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

function AddMemberForm({ users, onAdd, onCancel }) {
  const [userId, setUserId] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!userId) return
    await onAdd(userId)
    setUserId('')
  }

  return (
    <form onSubmit={submit}>
      <div className="row" style={{ marginBottom: 12 }}>
        <Field label="افزودن کاربر به این نقش">
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">— انتخاب کاربر</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.fullName} — {u.userName}</option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn btn-soft" disabled={!userId}>افزودن</button>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>بستن</button>
      </div>
    </form>
  )
}
