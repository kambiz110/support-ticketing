import { useState } from 'react'
import {
  useGetPositionsQuery,
  useCreatePositionMutation,
  useUpdatePositionMutation,
  useDeletePositionMutation,
  useGetUnitsQuery,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'

function flattenUnits(nodes, result = []) {
  for (const node of nodes ?? []) {
    result.push(node)
    flattenUnits(node.children, result)
  }
  return result
}

export default function PositionsPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const { data: positions, isLoading, refetch } = useGetPositionsQuery(includeInactive)
  const { data: unitTree } = useGetUnitsQuery()
  const create = useCreatePositionMutation()
  const update = useUpdatePositionMutation()
  const remove = useDeletePositionMutation()

  const units = flattenUnits(unitTree)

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
  const openEdit = (position) => {
    setEditing(position)
    setModalOpen(true)
  }
  const handleDelete = async (position) => {
    if (!confirm(`جایگاه «${position.title}» غیرفعال شود؟`)) return
    await remove.mutate(position.id)
    refetch()
  }

  return (
    <div className="grid">
      <Card
        title="جایگاه‌های شغلی"
        action={<button className="btn" onClick={openCreate}>ایجاد جایگاه</button>}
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
                <tr key={p.id}>
                  <td style={{ fontWeight: 500 }}>{p.title}</td>
                  <td className="muted">{p.organizationalUnitName ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${p.isActive ? 'success' : 'warning'}`}>
                      {p.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)}>ویرایش</button>
                      {p.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(p)}>حذف</button>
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
        <Modal
          title={editing ? 'ویرایش جایگاه' : 'ایجاد جایگاه'}
          onClose={() => setModalOpen(false)}
        >
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            units={units}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, units, onSave, onCancel }) {
  const [title, setTitle] = useState(editing?.title ?? '')
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)
  const [unitId, setUnitId] = useState(editing?.organizationalUnitId ?? '')

  const invalid = !title.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      title: title.trim(),
      isActive,
      organizationalUnitId: unitId || null,
    })
  }

  return (
    <form onSubmit={submit}>
      <Field label="عنوان جایگاه" hint="نام شغلی/جایگاه (الزامی)">
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </Field>
      <Field label="واحد سازمانی" hint="اختیاری">
        <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">— بدون واحد</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>{u.code} — {u.name}</option>
          ))}
        </select>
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
