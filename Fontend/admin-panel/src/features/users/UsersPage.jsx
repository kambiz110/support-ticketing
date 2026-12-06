import { useState } from 'react'
import { useGetUsersQuery, useCreateUserMutation, useUpdateUserMutation, useGetUnitsQuery, useGetPositionsQuery } from '../../app/api'
import { Card, Modal, Field, Badge, Pagination } from '../../components/ui'
import { MultiSelect } from '../../components/MultiSelect'
import { AppRoles } from '../../lib/statusMaps'

export default function UsersPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [roleFilter, setRoleFilter] = useState('')
  const [unitFilter, setUnitFilter] = useState(null)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [search, setSearch] = useState('')

  const [, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const { data, isLoading, refetch } = useGetUsersQuery({
    IsActive: includeInactive ? undefined : true,
    role: roleFilter || undefined,
    OrganizationalUnitId: unitFilter ?? undefined,
    page,
    pageSize,
    search,
  })
  const { data: units } = useGetUnitsQuery()
  const { data: positions } = useGetPositionsQuery()
  const create = useCreateUserMutation()
  const update = useUpdateUserMutation()

  const roleOptions = AppRoles.All.map((r) => ({ id: r, label: r }))

  const unitOptions = (units ?? [])
    .filter((u) => editing ? u.Id !== editing.OrganizationalUnitId : true)
    .map((u) => ({ id: u.Id, label: `${u.Code} — ${u.Name}` }))

  const positionOptions = (positions ?? [])
    .filter((p) => editing ? p.Id !== editing.OrganizationalUnitId : true)
    .map((p) => ({ id: p.Id, label: p.Title }))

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

  const openEdit = (user) => {
    setEditing(user)
    setModalOpen(true)
  }

  const selectedRoles = editing?.Roles ?? []

  return (
    <div className="grid">
      <Card title="کاربران سامانه">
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
              value={roleFilter ?? ''}
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
            >
              <option value="">همه نقش‌ها</option>
              {AppRoles.All.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>واحد سازمانی</label>
            <select
              value={unitFilter ?? ''}
              onChange={(e) => { setUnitFilter(e.target.value ? e.target.value : null); setPage(1) }}
            >
              <option value="">همه واحدها</option>
              {(units ?? []).map((u) => (
                <option key={u.Id} value={u.Id}>{u.Name}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>نمایش غیرفعال</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} />
              نمایش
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
              ) : data?.Items.length === 0 ? (
                <tr><td colSpan="7" className="muted">کاری برای نمایش وجود ندارد.</td></tr>
              ) : data?.Items.map((u) => (
                <tr key={u.Id}>
                  <td><code className="small">{u.UserName}</code></td>
                  <td>{u.FullName}</td>
                  <td className="muted">{u.OrganizationalUnitName ?? '—'}</td>
                  <td>
                    {u.Roles?.length === 0 ? (
                      <span className="muted">بدون نقش</span>
                    ) : (
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                        {u.Roles.map((r) => (
                          <Badge key={r} map={{ Role: r }} value={r} />
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="muted">
                    {u.PositionName ?? '—'}
                  </td>
                  <td>
                    <span className={`badge badge-${u.IsActive ? 'success' : 'warning'}`}>
                      {u.IsActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>ویرایش</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Pagination
          page={data?.Page ?? 1}
          pageSize={data?.PageSize ?? pageSize}
          totalCount={data?.TotalCount ?? 0}
          onChange={(p) => setPage(p)}
        />
      </Card>

      <Modal
        title={editing ? 'ویرایش کاربر' : 'ایجاد کاربر'}
        onClose={() => setModalOpen(false)}
      >
        <SaveForm
          editing={editing}
          units={unitOptions}
          positions={positionOptions}
          roles={roleOptions}
          selectedRoles={selectedRoles}
          onSave={handleSave}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
    </div>
  )
}

function SaveForm({ editing, units, positions, roles, selectedRoles, onSave, onCancel }) {
  const isCreate = !editing
  const [userName, setUserName] = useState(editing?.UserName ?? '')
  const [fullName, setFullName] = useState(editing?.FullName ?? '')
  const [email, setEmail] = useState(editing?.Email ?? '')
  const [password, setPassword] = useState('')
  const [unitId, setUnitId] = useState(editing?.OrganizationalUnitId ?? null)
  const [positionId, setPositionId] = useState(editing?.PositionId ?? null)
  const [selectedRoleIds, setSelectedRoleIds] = useState(selectedRoles)

  const invalid = isCreate
    ? !userName.trim() || !fullName.trim() || !password.trim()
    : !fullName.trim()

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    const request = {
      UserName: userName.trim(),
      FullName: fullName.trim(),
      Email: email.trim() || undefined,
      Password: password.trim() || undefined,
      OrganizationalUnitId: unitId,
      PositionId: positionId,
      Roles: selectedRoleIds,
      IsActive: true,
    }
    await onSave(request)
  }

  return (
    <form onSubmit={submit}>
      <div className="row" style={{ marginBottom: 16 }}>
        {isCreate && (
          <>
            <Field label="نام کاربری" hint="الزامی">
              <input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                required
              />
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
        <Field label="نام کامل" hint="الزامی">
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </Field>
        <Field label="نشانی ایمیل" hint="اختیاری">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      </div>
      <MultiSelect
        label="نقش‌ها"
        options={roles}
        value={selectedRoleIds}
        onChange={setSelectedRoleIds}
        placeholder="유전_choice"
      />
      <Field label="واحد سازمانی" hint="اختیاری">
        <select
          value={unitId ?? ''}
          onChange={(e) => setUnitId(e.target.value ? e.target.value : null)}
        >
          <option value="">— بدون واحد</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>{u.label}</option>
          ))}
        </select>
      </Field>
      <Field label="جایگاه شغلی" hint="اختیاری">
        <select
          value={positionId ?? ''}
          onChange={(e) => setPositionId(e.target.value ? e.target.value : null)}
        >
          <option value="">— بدون جایگاه</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </Field>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
        <button type="submit" className="btn" disabled={invalid}>
          {isCreate ? 'ایجاد کاربر' : 'ذخیره تغییرات'}
        </button>
      </div>
    </form>
  )
}
