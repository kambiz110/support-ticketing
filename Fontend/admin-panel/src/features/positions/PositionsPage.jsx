import { useState } from 'react'
import { useGetPositionsQuery, useCreatePositionMutation, useUpdatePositionMutation, useGetUnitsQuery } from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'

export default function PositionsPage() {
  const [includeInactive] = useState(false)
  const [, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const { data: positions, isLoading, refetch } = useGetPositionsQuery(includeInactive)
  const { data: units } = useGetUnitsQuery()
  const create = useCreatePositionMutation()
  const update = useUpdatePositionMutation()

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
  const openEdit = (position) => {
    setEditing(position)
    setModalOpen(true)
  }

  const unitOptions = (units?.map((u) => ({ id: u.Id, label: `${u.Code} — ${u.Name}` })) ?? [])

  return (
    <div className="grid">
      <Card
        title="جایگاه‌های شغلی"
        action={<button className="btn" onClick={openCreate}>ایجاد جایگاه</button>}
      >
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>عنوان</th>
                <th>واحد سازمانی</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="4" className="muted">در حال بارگذاری…</td></tr>
              ) : positions?.length === 0 ? (
                <tr><td colSpan="4" className="muted">هیچ جایگاهی در دسترس نیست.</td></tr>
              ) : positions?.map((p) => (
                <tr key={p.Id}>
                  <td style={{ fontWeight: 500 }}>{p.Title}</td>
                  <td className="muted">{p.OrganizationalUnitName ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${p.IsActive ? 'success' : 'warning'}`}>
                      {p.IsActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)}>ویرایش</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        title={editing ? 'ویرایش جایگاه' : 'ایجاد جایگاه'}
        onClose={() => setModalOpen(false)}
      >
        <SaveForm
          editing={editing}
          units={unitOptions}
          onSave={handleSave}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
    </div>
  )
}

function SaveForm({ editing, units, onSave, onCancel }) {
  const [title, setTitle] = useState(editing?.Title ?? '')
  const [isActive, setIsActive] = useState(editing?.IsActive ?? true)
  const [unitId, setUnitId] = useState(editing?.OrganizationalUnitId ?? null)

  const invalid = !title.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({ Title: title.trim(), IsActive: isActive, OrganizationalUnitId: unitId })
  }

  return (
    <form onSubmit={submit}>
      <Field label="عنوان جایگاه" hint="نام شغلی/جایگاه (الزامی)">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
      </Field>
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
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          فعال
        </label>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>ادامه بدون ذخیره</button>
          <button type="submit" className="btn" disabled={invalid}>ذخیره</button>
        </div>
      </div>
    </form>
  )
}
