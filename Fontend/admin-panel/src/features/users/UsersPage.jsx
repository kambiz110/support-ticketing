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
import { Card, Modal, Field, Pagination, Snackbar, ErrorAlert } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'
import { Icon } from '../../components/icons'
import { initialsOf } from '../../lib/format'
import { describeApiError, logApiError } from '../../lib/apiError'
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
  const [toast, setToast] = useState(null)

  const { data, isLoading, error, refetch } = useGetUsersQuery({
    isActive: includeInactive ? undefined : true,
    role: roleFilter || undefined,
    organizationalUnitId: unitFilter || undefined,
    page,
    pageSize,
    search: search || undefined,
  })
  const { data: unitTree } = useGetUnitsQuery()
  const { data: positions } = useGetPositionsQuery()
  const [create] = useCreateUserMutation()
  const [update] = useUpdateUserMutation()
  const [remove] = useDeleteUserMutation()
  const [resetPassword] = useResetUserPasswordMutation()

  const units = useMemo(() => flattenUnits(unitTree), [unitTree])
  const unitOptions = units.map((u) => ({ id: u.id, label: `${u.code} — ${u.name}` }))
  const positionOptions = (positions ?? []).map((p) => ({ id: p.id, label: p.title }))
  const roleOptions = AppRoles.All.map((r) => ({ id: r, label: ROLE_LABELS[r] ?? r }))

  // RTK Query does not throw on HTTP errors, so unwrap() is required: otherwise a rejected save
  // closed the dialog as if it had succeeded and the list never changed.
  const handleSave = async (request) => {
    setFormError('')
    if (editing && !editing.id) {
      console.error('[users] ویرایش بدون شناسه کاربر متوقف شد', { editing })
      setFormError('شناسه کاربر برای ویرایش مشخص نیست؛ فهرست را دوباره بارگذاری کنید.')
      return
    }
    setSaving(true)
    if (editing) {
      const { newPassword, ...payload } = request
      const url = `/api/v1/users/${editing.id}`
      console.info(`[users] PUT ${url}`, { userId: editing.id, body: payload, newPasswordChanged: Boolean(newPassword) })
      try {
        const response = await update({ id: editing.id, ...payload }).unwrap()
        console.info(`[users] PUT ${url} → موفق`, response ?? '(پاسخ خالی، 204)')
        if (newPassword) {
          console.info(`[users] POST ${url}/reset-password`)
          await resetPassword({ id: editing.id, newPassword }).unwrap()
        }
        setToast({ message: 'تغییرات کاربر ذخیره شد.', tone: 'success' })
        setModalOpen(false)
        setEditing(null)
      } catch (err) {
        logApiError('users', err, { method: 'PUT', url, body: payload })
        setFormError(describeApiError(err, 'ذخیره تغییرات انجام نشد.'))
      } finally {
        setSaving(false)
        // Refresh even after a partial failure (e.g. the password reset was rejected after the
        // profile update was saved), so the list never keeps showing stale values.
        refetch()
      }
      return
    }

    console.info('[users] POST /api/v1/users', { body: request })
    try {
      const created = await create(request).unwrap()
      console.info('[users] POST /api/v1/users → موفق', created)
      setToast({ message: 'کاربر جدید ایجاد شد.', tone: 'success' })
      setModalOpen(false)
      setEditing(null)
    } catch (err) {
      logApiError('users', err, { method: 'POST', url: '/api/v1/users', body: request })
      setFormError(describeApiError(err, 'ایجاد کاربر انجام نشد.'))
    } finally {
      setSaving(false)
      // Refresh even after a partial failure (e.g. the password reset was rejected after the
      // profile update was saved), so the list never keeps showing stale values.
      refetch()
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
    console.info(`[users] DELETE /api/v1/users/${user.id}`)
    try {
      await remove(user.id).unwrap()
      setToast({ message: 'حساب کاربر غیرفعال شد.', tone: 'success' })
    } catch (err) {
      logApiError('users', err, { method: 'DELETE', url: `/api/v1/users/${user.id}` })
      setToast({ message: describeApiError(err, 'غیرفعال‌سازی انجام نشد.'), tone: 'error' })
    }
    refetch()
  }

  return (
    <div className="grid">
      <div className="page-head">
        <div>
          <h1>کاربران سامانه</h1>
          <p className="subtitle">مدیریت حساب‌ها، نقش‌ها، واحد سازمانی و وضعیت دسترسی کاربران.</p>
        </div>
        {canManageRoles && (
          <button type="button" className="btn" onClick={openCreate}>
            <Icon name="plus" size={18} />
            ایجاد کاربر
          </button>
        )}
      </div>

      <Card>
        {error ? <div style={{ marginBottom: 16 }}><ErrorAlert error={error} /></div> : null}
        <div className="toolbar">
          <div className="search-field">
            <Icon name="search" size={18} />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="جستجو در نام و نام کاربری…"
              aria-label="جستجو در کاربران"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
            aria-label="فیلتر نقش"
          >
            <option value="">همه نقش‌ها</option>
            {AppRoles.All.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>
            ))}
          </select>
          <select
            value={unitFilter}
            onChange={(e) => { setUnitFilter(e.target.value); setPage(1) }}
            aria-label="فیلتر واحد سازمانی"
          >
            <option value="">همه واحدها</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <label className="switch">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => { setIncludeInactive(e.target.checked); setPage(1) }}
            />
            <span className="switch-track" aria-hidden="true" />
            نمایش غیرفعال‌ها
          </label>
          <button
            type="button"
            className="icon-btn"
            onClick={() => refetch()}
            title="به‌روزرسانی فهرست"
            aria-label="به‌روزرسانی فهرست"
          >
            <Icon name="refresh" size={18} />
          </button>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>کاربر</th>
                <th>واحد سازمانی</th>
                <th>نقش‌ها</th>
                <th>جایگاه</th>
                <th>وضعیت</th>
                <th style={{ textAlign: 'end' }}>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="6" className="muted">در حال بارگذاری…</td></tr>
              ) : data?.items?.length === 0 ? (
                <tr><td colSpan="6" className="muted">کاری برای نمایش وجود ندارد.</td></tr>
              ) : data?.items?.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="user-cell">
                      <span className="avatar avatar-sm" aria-hidden="true">{initialsOf(u.fullName)}</span>
                      <div>
                        <div className="user-cell-name">{u.fullName}</div>
                        <div className="small muted" dir="ltr">{u.userName}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="chip">
                      <Icon name="building" size={15} />
                      {u.organizationalUnitName ?? 'بدون واحد'}
                    </span>
                  </td>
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
                  <td>
                    <span className="chip">
                      <Icon name="briefcase" size={15} />
                      {u.positionName ?? 'بدون جایگاه'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-${u.isActive ? 'success' : 'warning'}`}>
                      {u.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <Link className="icon-btn icon-btn-sm" to={`/users/${u.id}`} title="جزئیات" aria-label={`جزئیات ${u.fullName}`}>
                        <Icon name="eye" size={17} />
                      </Link>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => openEdit(u)}
                        title="ویرایش"
                        aria-label={`ویرایش ${u.fullName}`}
                      >
                        <Icon name="edit" size={17} />
                      </button>
                      {canDelete && u.isActive && (
                        <button
                          className="icon-btn icon-btn-sm icon-btn-danger"
                          onClick={() => handleDelete(u)}
                          title="غیرفعال‌سازی حساب"
                          aria-label={`غیرفعال‌سازی ${u.fullName}`}
                        >
                          <Icon name="trash" size={17} />
                        </button>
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
          subtitle={editing ? `حساب «${editing.fullName}» را ویرایش می‌کنید.` : 'یک حساب کاربری جدید بسازید.'}
          icon={editing ? 'edit' : 'user'}
          size="lg"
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

      <Snackbar
        message={toast?.message}
        tone={toast?.tone}
        onClose={() => setToast(null)}
      />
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
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true"><Icon name="badge" size={18} /></span>
          <div>
            <h3>اطلاعات حساب</h3>
            <p className="small muted">نام کاربر و راه تماس او.</p>
          </div>
        </div>
        <div className="form-grid">
          {isCreate ? (
            <Field label="نام کاربری" icon="user" hint="الزامی؛ پس از ایجاد قابل تغییر نیست.">
              <input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                autoComplete="off"
                dir="ltr"
                required
              />
            </Field>
          ) : (
            <Field label="نام کاربری" icon="user" hint="نام کاربری پس از ایجاد تغییر نمی‌کند.">
              <input value={editing?.userName ?? ''} dir="ltr" disabled />
            </Field>
          )}
          <Field label="نام کامل" icon="badge" hint="الزامی">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </Field>
          <Field label="نشانی ایمیل" icon="mail" hint="اختیاری">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
          </Field>
          {isCreate ? (
            <Field label="رمز عبور" icon="lock" hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، حرف کوچک و رقم.">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
          ) : (
            <Field label="بازنشانی رمز عبور" icon="key" hint="اختیاری؛ با پر کردن این فیلد رمز کاربر جایگزین می‌شود.">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                disabled={!canManageRoles}
              />
            </Field>
          )}
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true"><Icon name="building" size={18} /></span>
          <div>
            <h3>سازمان و جایگاه</h3>
            <p className="small muted">واحد سازمانی و جایگاه شغلی کاربر در اداره.</p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="واحد سازمانی" icon="building" hint="اختیاری">
            <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">— بدون واحد</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </select>
          </Field>
          <Field label="جایگاه شغلی" icon="briefcase" hint="اختیاری">
            <select value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="">— بدون جایگاه</option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true"><Icon name="shield" size={18} /></span>
          <div>
            <h3>نقش‌ها و دسترسی</h3>
            <p className="small muted">دسترسی‌های سامانه از طریق نقش‌های انتخاب‌شده اعمال می‌شود.</p>
          </div>
        </div>
        {canManageRoles ? (
          <MultiSelect
            label="نقش‌ها"
            options={roles}
            value={selectedRoles}
            onChange={setSelectedRoles}
          />
        ) : (
          <div className="field">
            <label><Icon name="shield" size={15} className="field-icon" />نقش‌ها</label>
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
      </section>

      <div className="modal-actions">
        <label className="switch" title="حساب غیرفعال نمی‌تواند وارد سامانه شود.">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={!canManageRoles}
          />
          <span className="switch-track" aria-hidden="true" />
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
