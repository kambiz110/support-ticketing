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
  useGetSkillsQuery,
  useGetUserSkillsQuery,
  useAssignUserSkillMutation,
  useRemoveUserSkillMutation,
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
  const [passwordTarget, setPasswordTarget] = useState(null)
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

  const units = useMemo(() => flattenUnits(unitTree), [unitTree])
  const unitOptions = units.map((u) => ({ id: u.id, label: `${u.code} — ${u.name}` }))
  const positionOptions = (positions ?? []).map((p) => ({ id: p.id, label: p.title }))
  const roleOptions = AppRoles.All.map((r) => ({ id: r, label: ROLE_LABELS[r] ?? r }))

  const handleSave = async (request) => {
    setFormError('')
    if (editing && !editing.id) {
      console.error('[users] ویرایش بدون شناسه کاربر متوقف شد', { editing })
      setFormError('شناسه کاربر برای ویرایش مشخص نیست؛ فهرست را دوباره بارگذاری کنید.')
      return
    }
    setSaving(true)
    if (editing) {
      const url = `/api/v1/users/${editing.id}`
      console.info(`[users] PUT ${url}`, { userId: editing.id, body: request })
      try {
        const response = await update({ id: editing.id, ...request }).unwrap()
        console.info(`[users] PUT ${url} → موفق`, response ?? '(پاسخ خالی، 204)')
        setToast({ message: 'تغییرات کاربر ذخیره شد.', tone: 'success' })
        setModalOpen(false)
        setEditing(null)
      } catch (err) {
        logApiError('users', err, { method: 'PUT', url, body: request })
        setFormError(describeApiError(err, 'ذخیره تغییرات انجام نشد.'))
      } finally {
        setSaving(false)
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
        <div className="row">
          {typeof data?.totalCount === 'number' ? (
            <span className="chip chip-primary">
              <Icon name="user" size={15} />
              <span>{data.totalCount} کاربر</span>
            </span>
          ) : null}
          {canManageRoles && (
            <button type="button" className="btn" onClick={openCreate}>
              <Icon name="plus" size={18} />
              ایجاد کاربر
            </button>
          )}
        </div>
      </div>

      <Card>
        {error ? (
          <div style={{ marginBottom: 16 }}>
            <ErrorAlert error={error} />
          </div>
        ) : null}

        <div className="toolbar">
          <div className="search-field">
            <Icon name="search" size={18} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="جستجو در نام، نام خانوادگی یا شماره پرسنلی…"
              aria-label="جستجو در کاربران"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value)
              setPage(1)
            }}
            aria-label="فیلتر نقش"
          >
            <option value="">همه نقش‌ها</option>
            {AppRoles.All.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] ?? r}
              </option>
            ))}
          </select>

          <select
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value)
              setPage(1)
            }}
            aria-label="فیلتر واحد سازمانی"
          >
            <option value="">همه واحدها</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <label className="switch">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => {
                setIncludeInactive(e.target.checked)
                setPage(1)
              }}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>نمایش غیرفعال‌ها</span>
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
                <tr>
                  <td colSpan="6" className="muted">
                    در حال بارگذاری…
                  </td>
                </tr>
              ) : data?.items?.length === 0 ? (
                <tr>
                  <td colSpan="6" className="muted">
                    کاربری برای نمایش وجود ندارد.
                  </td>
                </tr>
              ) : (
                data?.items?.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <span className="avatar avatar-sm" aria-hidden="true">
                          {initialsOf(u.fullName)}
                        </span>
                        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                          {u.rank ? (
                            <span className="chip chip-tertiary" style={{ minHeight: 22, padding: '0 8px', fontSize: '0.72rem' }}>
                              {u.rank}
                            </span>
                          ) : null}
                          <span className="user-cell-name">{u.fullName}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="chip">
                        <Icon name="building" size={15} />
                        <span>{u.organizationalUnitName ?? 'بدون واحد'}</span>
                      </span>
                    </td>
                    <td>
                      {u.roles?.length === 0 ? (
                        <span className="muted">بدون نقش</span>
                      ) : (
                        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                          {u.roles?.map((r) => (
                            <span key={r} className="badge badge-info">
                              {ROLE_LABELS[r] ?? r}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="chip">
                        <Icon name="briefcase" size={15} />
                        <span>{u.positionName ?? 'بدون جایگاه'}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${u.isActive ? 'success' : 'warning'}`}>
                        {u.isActive ? 'فعال' : 'غیرفعال'}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions">
                        <Link
                          className="icon-btn icon-btn-sm"
                          to={`/users/${u.id}`}
                          title="جزئیات"
                          aria-label={`جزئیات ${u.fullName}`}
                        >
                          <Icon name="eye" size={17} />
                        </Link>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => openEdit(u)}
                          title="ویرایش"
                          aria-label={`ویرایش ${u.fullName}`}
                        >
                          <Icon name="edit" size={17} />
                        </button>
                        {canManageRoles && (
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => setPasswordTarget(u)}
                            title="بازنشانی رمز عبور"
                            aria-label={`بازنشانی رمز عبور ${u.fullName}`}
                          >
                            <Icon name="key" size={17} />
                          </button>
                        )}
                        {canDelete && u.isActive && (
                          <button
                            type="button"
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
                ))
              )}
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
          subtitle={editing ? `ویرایش مشخصات و سطح دسترسی «${editing.fullName}»` : 'یک حساب کاربری جدید بسازید.'}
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

      {passwordTarget && (
        <Modal
          title="بازنشانی رمز عبور"
          subtitle={`تعیین رمز جدید برای «${passwordTarget.fullName}»`}
          icon="key"
          onClose={() => setPasswordTarget(null)}
        >
          <ResetPasswordForm
            key={passwordTarget.id}
            user={passwordTarget}
            onCancel={() => setPasswordTarget(null)}
            onSaved={() => {
              setPasswordTarget(null)
              setToast({ message: 'رمز عبور کاربر بازنشانی شد.', tone: 'success' })
            }}
          />
        </Modal>
      )}

      <Snackbar message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </div>
  )
}

function SaveForm({ editing, units, positions, roles, canManageRoles, error, saving, onSave, onCancel }) {
  const isCreate = !editing
  const [fullName, setFullName] = useState(editing?.fullName ?? '')
  const [personnelNumber, setPersonnelNumber] = useState(editing?.personnelNumber ?? '')
  const [rank, setRank] = useState(editing?.rank ?? '')
  const [password, setPassword] = useState('')
  const [unitId, setUnitId] = useState(editing?.organizationalUnitId ?? '')
  const [positionId, setPositionId] = useState(editing?.positionId ?? '')
  const [selectedRoles, setSelectedRoles] = useState(editing?.roles ?? [])
  const [pendingSkills, setPendingSkills] = useState(null) // null = کاربر هنوز تغییر نداده
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const { data: allSkills } = useGetSkillsQuery()
  const { data: currentUserSkills } = useGetUserSkillsQuery(
    editing?.id ?? '00000000-0000-0000-0000-000000000000',
    { skip: !editing?.id }
  )
  const [assignSkill] = useAssignUserSkillMutation()
  const [removeSkill] = useRemoveUserSkillMutation()

  const currentSkillIds = (currentUserSkills ?? []).map((us) => us.skillId)
  const effectiveSelectedSkills = pendingSkills ?? currentSkillIds

  const skillOptions = (allSkills ?? [])
    .filter((s) => s.isActive)
    .map((s) => ({ id: s.id, label: s.name }))

  const assignedSkillIds = useMemo(() => new Set((currentUserSkills ?? []).map((us) => us.skillId)), [
    currentUserSkills,
  ])

  const invalid = isCreate
    ? !fullName.trim() || !personnelNumber.trim() || !password.trim()
    : !fullName.trim()

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    const request = {
      fullName: fullName.trim(),
      personnelNumber: personnelNumber.trim() || null,
      rank: rank.trim() || null,
      organizationalUnitId: unitId || null,
      positionId: positionId || null,
      roles: selectedRoles,
      isActive,
    }
    if (isCreate) {
      // در بک‌اند و دیتابیس نام کاربری همان شماره پرسنلی ذخیره می‌شود.
      request.userName = personnelNumber.trim()
      request.password = password
    }

    if (editing) {
      await onSave(request)
      // همگام‌سازی مهارت‌ها: مهارت‌های جدید را اختصاص داده و مهارت‌های برداشته‌شده را حذف می‌کند.
      const userId = editing.id
      const toAdd = effectiveSelectedSkills.filter((id) => !assignedSkillIds.has(id))
      const toRemove = (currentUserSkills ?? [])
        .filter((us) => !effectiveSelectedSkills.includes(us.skillId))
        .map((us) => us.skillId)

      await Promise.all(toAdd.map((skillId) => assignSkill({ userId, skillId, level: 1 }).unwrap()))
      await Promise.all(toRemove.map((skillId) => removeSkill({ userId, skillId }).unwrap()))
    } else {
      await onSave(request)
    }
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
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      {editing ? (
        <div
          className="profile"
          style={{
            background: 'var(--surface-container-lowest)',
            border: '1px solid var(--outline-variant)',
            borderRadius: 'var(--shape-lg)',
            padding: '12px 16px',
            marginBottom: 16,
          }}
        >
          <span className="avatar" aria-hidden="true">
            {initialsOf(fullName || editing.fullName)}
          </span>
          <div className="profile-meta" style={{ flex: 1 }}>
            <div className="row" style={{ gap: 8 }}>
              <strong style={{ fontSize: '0.96rem' }}>{fullName || editing.fullName}</strong>
              <span className={`badge badge-${isActive ? 'success' : 'warning'}`}>
                {isActive ? 'فعال' : 'غیرفعال'}
              </span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {personnelNumber ? (
                <span className="chip chip-muted" dir="ltr" title="شماره پرسنلی / نام کاربری">
                  {personnelNumber}
                </span>
              ) : null}
              {rank ? <span className="chip chip-tertiary">{rank}</span> : null}
            </div>
          </div>
        </div>
      ) : null}

      <section style={sectionCardStyle}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="badge" size={18} />
          </span>
          <div>
            <h3>اطلاعات حساب و احراز هویت</h3>
          </div>
        </div>

        <div className="form-grid">
          <Field label="نام و نام خانوادگی" icon="badge" hint="الزامی">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </Field>

          <Field
            label="شماره پرسنلی"
            icon="badge"
            hint={isCreate ? 'الزامی؛ همان نام کاربری در سامانه ذخیره می‌شود.' : 'اختیاری'}
          >
            <input
              value={personnelNumber}
              onChange={(e) => setPersonnelNumber(e.target.value)}
              dir="ltr"
              pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,19}"
              title="۳ تا ۲۰ کاراکتر؛ حروف انگلیسی، رقم، نقطه، خط تیره یا زیرخط و شروع با حرف یا رقم"
              required={isCreate}
            />
          </Field>

          <Field label="درجه" icon="star" hint="اختیاری" className="span-2">
            <input
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              placeholder="مثلاً ستوان دوم"
            />
          </Field>

          {isCreate ? (
            <Field
              label="رمز عبور"
              icon="lock"
              hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، حرف کوچک و رقم."
              className="span-2"
              style={{ marginBottom: 0 }}
            >
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
          ) : null}
        </div>
      </section>

      <section style={sectionCardStyle}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="building" size={18} />
          </span>
          <div>
            <h3>سازمان و جایگاه</h3>
            <p className="small muted">واحد سازمانی و جایگاه شغلی کاربر در اداره.</p>
          </div>
        </div>

        <div className="form-grid">
          <Field label="واحد سازمانی" icon="building" hint="اختیاری" style={{ marginBottom: 0 }}>
            <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">— بدون واحد</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="جایگاه شغلی" icon="briefcase" hint="اختیاری" style={{ marginBottom: 0 }}>
            <select value={positionId} onChange={(e) => setPositionId(e.target.value)}>
              <option value="">— بدون جایگاه</option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section style={{ ...sectionCardStyle, marginBottom: 0 }}>
        <div className="form-section-head">
          <span className="form-section-icon" aria-hidden="true">
            <Icon name="shield" size={18} />
          </span>
          <div>
            <h3>نقش‌ها و دسترسی</h3>
            <p className="small muted">دسترسی‌های سامانه از طریق نقش‌های انتخاب‌شده اعمال می‌شود.</p>
          </div>
        </div>

        {canManageRoles ? (
          <MultiSelect label="نقش‌ها" options={roles} value={selectedRoles} onChange={setSelectedRoles} />
        ) : (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>
              <Icon name="shield" size={15} className="field-icon" />
              <span>نقش‌ها</span>
            </label>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {selectedRoles.length === 0 ? (
                <span className="muted">بدون نقش</span>
              ) : (
                selectedRoles.map((role) => (
                  <span key={role} className="badge badge-info">
                    {ROLE_LABELS[role] ?? role}
                  </span>
                ))
              )}
            </div>
            <span className="small muted">تغییر نقش‌ها فقط توسط مدیر سامانه مجاز است.</span>
          </div>
        )}
      </section>

      {!isCreate && (
        <section style={{ ...sectionCardStyle, marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon" aria-hidden="true">
              <Icon name="star" size={18} />
            </span>
            <div>
              <h3>مهارت‌ها و تخصص‌ها</h3>
              <p className="small muted">تخصص‌های کاربر و سطح تسلط او (سطح پیش‌فرض ۱ = مقدماتی).</p>
            </div>
          </div>

          <MultiSelect
            label="تخصص‌ها"
            options={skillOptions}
            value={effectiveSelectedSkills}
            onChange={setPendingSkills}
            placeholder="هیچ تخصصی تعریف نشده است."
            hint="می‌توانید چند تخصص را برای این کاربر انتخاب کنید."
          />
        </section>
      )}

      <div className="modal-actions">
        <label className="switch" title="حساب غیرفعال نمی‌تواند وارد سامانه شود.">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={!canManageRoles}
          />
          <span className="switch-track" aria-hidden="true" />
          <span>حساب فعال</span>
        </label>

        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || saving}>
            <Icon name={isCreate ? 'plus' : 'check'} size={18} />
            {saving ? 'در حال ذخیره…' : isCreate ? 'ایجاد کاربر' : 'ذخیره تغییرات'}
          </button>
        </div>
      </div>
    </form>
  )
}

function ResetPasswordForm({ user, onCancel, onSaved }) {
  const [resetPassword, { isLoading }] = useResetUserPasswordMutation()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')

  const mismatch = confirm.length > 0 && confirm !== password
  const invalid = !password.trim() || !confirm.trim() || password !== confirm

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setError('')
    console.info(`[users] POST /api/v1/users/${user.id}/reset-password`)
    try {
      await resetPassword({ id: user.id, newPassword: password }).unwrap()
      onSaved()
    } catch (err) {
      logApiError('users', err, { method: 'POST', url: `/api/v1/users/${user.id}/reset-password` })
      setError(describeApiError(err, 'بازنشانی رمز عبور انجام نشد.'))
    }
  }

  return (
    <form onSubmit={submit}>
      {error ? (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="form-grid" style={{ marginBottom: 16 }}>
        <Field
          label="رمز عبور جدید"
          icon="key"
          hint="حداقل ۸ کاراکتر، شامل حرف بزرگ، حرف کوچک و رقم."
          style={{ marginBottom: 0 }}
        >
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>

        <Field
          label="تکرار رمز عبور"
          icon="key"
          hint={mismatch ? 'رمز و تکرار آن یکسان نیستند.' : 'برای جلوگیری از اشتباه، رمز را دوباره وارد کنید.'}
          style={{ marginBottom: 0 }}
        >
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
            aria-invalid={mismatch}
          />
        </Field>
      </div>

      <div className="modal-actions">
        <span />
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={invalid || isLoading}>
            <Icon name="key" size={18} />
            {isLoading ? 'در حال بازنشانی…' : 'بازنشانی رمز'}
          </button>
        </div>
      </div>
    </form>
  )
}
