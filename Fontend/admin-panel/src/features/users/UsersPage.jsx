import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useResetUserPasswordMutation,
  useGetUnitsQuery,
  useGetPositionsQuery,
} from '../../app/api'
import { selectRoles } from '../auth/authSlice'
import { Card, Modal, Field, Pagination } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'
import { AppRoles, ROLE_LABELS } from '../../lib/statusMaps'

function flattenUnits(nodes, result = []) {
  for (const node of nodes ?? []) {
    result.push(node)
    flattenUnits(node.children, result)
  }
  return result
}

export default function UsersPage() {
  const currentRoles = useSelector(selectRoles)
  const canManageRoles = currentRoles.includes(AppRoles.SystemAdministrator)
  const canDelete = canManageRoles

  const [includeInactive, setIncludeInactive] = useState(false)
  const [roleFilter, setRoleFilter] = useState('')
  const [unitFilter, setUnitFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const { data, isLoading, refetch } = useGetUsersQuery({
    isActive: includeInactive ? undefined : true,
    role: roleFilter || undefined,
    organizationalUnitId: unitFilter || undefined,
    page,
    pageSize,
    search: search || undefined,
  })
  const { data: unitTree } = useGetUnitsQuery()
  const { data: positions } = useGetPositionsQuery()
  const create = useCreateUserMutation()
  const update = useUpdateUserMutation()
  const remove = useDeleteUserMutation()
  const resetPassword = useResetUserPasswordMutation()

  const units = useMemo(() => flattenUnits(unitTree), [unitTree])
  const unitOptions = units.map((u) => ({ id: u.id, label: `${u.code} — ${u.name}` }))
  const positionOptions = (positions ?? []).map((p) => ({ id: p.id, label: p.title }))
  const roleOptions = AppRoles.All.map((r) => ({ id: r, label: ROLE_LABELS[r] ?? r }))

  // RTK Query does not throw on HTTP errors, so unwrap() is required: otherwise a rejected save
  // closed the dialog as if it had succeeded and the list never changed.
  const handleSave = async (request) => {
    setFormError('')
    setSaving(true)
    try {
      if (editing) {
        const { newPassword, ...payload } = request
        await update.mutate({ id: editing.id, ...payload }).unwrap()
        if (newPassword) {
          await resetPassword.mutate({ id: editing.id, newPassword }).unwrap()
        }
      } else {
        await create.mutate(request).unwrap()
      }
      setModalOpen(false)
      setEditing(null)
      refetch()
    } catch (err) {
      setFormError(err?.data?.detail ?? 'ذخیره تغییرات انجام نشد.')
    } finally {
      setSaving(false)
    }
  }

  const openCreate = () => {
    setEditing(null)
    setFormError('')
    setModalOpen(true)
  }
  const openEdit = (user) => {
    setEditing(user)
    setFormError('')
    setModalOpen(true)
  }
  const handleDelete = async (user) => {
    if (!confirm(`حساب «${user.fullName}» غیرفعال شود؟`)) return
    await remove.mutate(user.id)
    refetch()
  }

  return (
    <div className="grid">
      <Card
        title="کاربران سامانه"
        action={<button className="btn" onClick={openCreate}>ایجاد کاربر</button>}
      >
        <div className="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>جستجو</label>
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="نام، نام کاربری"
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>نقش</label>
            <select
              value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
            >
              <option value="">همه نقش‌ها</option>
              {AppRoles.All.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>واحد سازمانی</label>
            <select
              value={unitFilter}
              onChange={(e) => { setUnitFilter(e.target.value); setPage(1) }}
            >
              <option value="">همه واحدها</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>وضعیت</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => { setIncludeInactive(e.target.checked); setPage(1) }}
              />
              نمایش غیرفعال‌ها
            </label>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نام کاربری</th>
                <th>نام کامل</th>
                <th>واحد سازمانی</th>
                <th>نقش‌ها</th>
                <th>جایگاه</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="7" className="muted">در حال بارگذاری…</td></tr>
              ) : data?.items?.length === 0 ? (
                <tr><td colSpan="7" className="muted">کاری برای نمایش وجود ندارد.</td></tr>
              ) : data?.items?.map((u) => (
                <tr key={u.id}>
                  <td><code className="small">{u.userName}</code></td>
                  <td>{u.fullName}</td>
                  <td className="muted">{u.organizationalUnitName ?? '—'}</td>
                  <td>
                    {u.roles?.length === 0 ? (
                      <span className="muted">بدون نقش</span>
                    ) : (
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {u.roles?.map((r) => (
                          <span key={r} className="badge badge-info">{ROLE_LABELS[r] ?? r}</span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="muted">{u.positionName ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${u.isActive ? 'success' : 'warning'}`}>
                      {u.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <Link className="btn btn-ghost btn-sm" to={`/users/${u.id}`}>جزئیات</Link>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>ویرایش</button>
                      {canDelete && u.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u)}>حذف</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Pagination
          page={data?.page ?? 1}
          pageSize={data?.pageSize ?? pageSize}
          totalCount={data?.totalCount ?? 0}
          onChange={(p) => setPage(p)}
        />
      </Card>

      {modalOpen && (
        <Modal
          title={editing ? 'ویرایش کاربر' : 'ایجاد کاربر'}
          onClose={() => setModalOpen(false)}
        >
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            units={unitOptions}
            positions={positionOptions}
            roles={roleOptions}
            canManageRoles={canManageRoles}
            error={formError}
            saving={saving}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, units, positions, roles, canManageRoles, error, saving, onSave, onCancel }) {
  const isCreate = !editing
  const [userName, setUserName] = useState(editing?.userName ?? '')
  const [fullName, setFullName] = useState(editing?.fullName ?? '')
  const [email, setEmail] = useState(editing?.email ?? '')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [unitId, setUnitId] = useState(editing?.organizationalUnitId ?? '')
  const [positionId, setPositionId] = useState(editing?.positionId ?? '')
  const [selectedRoles, setSelectedRoles] = useState(editing?.roles ?? [])
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = isCreate
    ? !userName.trim() || !fullName.trim() || !password.trim()
    : !fullName.trim()

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    const request = {
      fullName: fullName.trim(),
      email: email.trim() || null,
      organizationalUnitId: unitId || null,
      positionId: positionId || null,
      roles: selectedRoles,
      isActive,
    }
    if (isCreate) {
      request.userName = userName.trim()
      request.password = password
    } else if (newPassword) {
      request.newPassword = newPassword
    }
    await onSave(request)
  }

  return (
    <form onSubmit={submit}>
      {error ? <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div> : null}

      <div className="row" style={{ marginBottom: 16 }}>
        {isCreate && (
          <>
            <Field label="نام کاربری" hint="الزامی">
              <input value={userName} onChange={(e) => setUserName(e.target.value)} required />
            </Field>
            <Field label="رمز عبور" hint="الزامی (حداقل ۸ کاراکتر)">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
          </>
        )}
        {!isCreate && (
          <Field label="نام کاربری" hint="نام کاربری پس از ایجاد تغییر نمی‌کند.">
            <input value={editing?.userName ?? ''} disabled />
          </Field>
        )}
        <Field label="نام کامل" hint="الزامی">
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </Field>
        <Field label="نشانی ایمیل" hint="اختیاری">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>

      {canManageRoles ? (
        <MultiSelect
          label="نقش‌ها و سطح دسترسی"
          options={roles}
          value={selectedRoles}
          onChange={setSelectedRoles}
          hint="دسترسی‌های سامانه از طریق نقش‌های انتخاب‌شده اعمال می‌شود."
        />
      ) : (
        <div className="field">
          <label>نقش‌ها و سطح دسترسی</label>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {selectedRoles.length === 0 ? (
              <span className="muted">بدون نقش</span>
            ) : selectedRoles.map((role) => (
              <span key={role} className="badge badge-info">{ROLE_LABELS[role] ?? role}</span>
            ))}
          </div>
          <span className="small muted">تغییر نقش‌ها فقط توسط مدیر سامانه مجاز است.</span>
        </div>
      )}

      {!isCreate && canManageRoles ? (
        <Field
          label="بازنشانی رمز عبور"
          hint="اختیاری؛ اگر پر شود رمز عبور کاربر با این مقدار جایگزین می‌شود (حداقل ۸ کاراکتر)."
        >
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
      ) : null}

      <Field label="واحد سازمانی" hint="اختیاری">
        <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">— بدون واحد</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>{u.label}</option>
          ))}
        </select>
      </Field>
      <Field label="جایگاه شغلی" hint="اختیاری">
        <select value={positionId} onChange={(e) => setPositionId(e.target.value)}>
          <option value="">— بدون جایگاه</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </Field>

      <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          حساب فعال
        </label>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            {saving ? 'در حال ذخیره…' : isCreate ? 'ایجاد کاربر' : 'ذخیره تغییرات'}
          </button>
        </div>
      </div>
    </form>
  )
}
