import { useMemo, useState } from 'react'
import {
  useGetUnitsQuery,
  useCreateOrgUnitMutation,
  useUpdateOrgUnitMutation,
  useDeleteOrgUnitMutation,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'
import { OrgUnitTree } from '../../components/OrgUnitTree'

function flattenUnits(nodes, result = []) {
  for (const node of nodes ?? []) {
    result.push(node)
    flattenUnits(node.children, result)
  }
  return result
}

export default function OrgUnitsPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)
  const [includeInactive, setIncludeInactive] = useState(false)

  const { data, isLoading, refetch } = useGetUnitsQuery(includeInactive)
  const create = useCreateOrgUnitMutation()
  const update = useUpdateOrgUnitMutation()
  const remove = useDeleteOrgUnitMutation()

  const units = useMemo(() => flattenUnits(data), [data])
  const unitsById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])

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
  const openEdit = (unit) => {
    setEditing(unit)
    setModalOpen(true)
  }
  const handleDelete = async (unit) => {
    if (!confirm(`واحد «${unit.name}» غیرفعال شود؟`)) return
    await remove.mutate(unit.id)
    if (selected?.id === unit.id) setSelected(null)
    refetch()
  }

  const selectedUnit = selected ?? editing
  const selectedParent = selectedUnit?.parentId ? unitsById.get(selectedUnit.parentId) : null

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
      <Card
        title="واحدهای سازمانی"
        action={<button className="btn" onClick={openCreate}>ایجاد واحد</button>}
      >
        <div className="row" style={{ marginBottom: 14 }}>
          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              style={{ width: 'auto' }}
            />
            نمایش واحدهای غیرفعال
          </label>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>کد</th>
                <th>نام</th>
                <th>والد</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="5" className="muted">در حال بارگذاری…</td></tr>
              ) : units.length === 0 ? (
                <tr><td colSpan="5" className="muted">هیچ واحدی در دسترس نیست.</td></tr>
              ) : units.map((u) => (
                <tr key={u.id}>
                  <td><code className="small">{u.code}</code></td>
                  <td>{u.name}</td>
                  <td className="muted">
                    {u.parentId ? unitsById.get(u.parentId)?.name ?? '—' : 'ریشه'}
                  </td>
                  <td>
                    <span className={`badge badge-${u.isActive ? 'success' : 'warning'}`}>
                      {u.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(u)}>ویرایش</button>
                      {u.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u)}>حذف</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="card">
        <div className="card-head"><h2>درخت واحدها</h2></div>
        <div style={{ padding: 8, background: 'var(--surface-container-low)' }}>
          {isLoading ? (
            <span className="muted">در حال بارگذاری…</span>
          ) : (
            <OrgUnitTree
              units={units}
              selectedId={selectedUnit?.id}
              onSelect={(u) => setSelected(u)}
            />
          )}
        </div>
        {selectedUnit && (
          <div style={{ marginTop: 16 }}>
            <div className="stat-label">واحد انتخاب‌شده</div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{selectedUnit.name}</div>
            <div className="small muted">
              کد {selectedUnit.code} — والد: {selectedParent?.name ?? 'ریشه'}
            </div>
            <button className="btn btn-soft btn-sm" style={{ marginTop: 12 }} onClick={() => openEdit(selectedUnit)}>
              ویرایش این واحد
            </button>
          </div>
        )}
      </div>

      {modalOpen && (
        <Modal
          title={editing ? 'ویرایش واحد سازمانی' : 'ایجاد واحد سازمانی'}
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
  const [name, setName] = useState(editing?.name ?? '')
  const [code, setCode] = useState(editing?.code ?? '')
  const [parentId, setParentId] = useState(editing?.parentId ?? '')
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = !name.trim() || !code.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      parentId: parentId || null,
      isActive,
    })
  }

  const unitOptions = units.filter((u) => u.id !== editing?.id)

  return (
    <form onSubmit={submit}>
      <Field label="نام واحد" hint="الزامی">
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="کد واحد" hint="الزامی؛ حروف بزرگ انگلیسی، عدد و خط تیره">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          maxLength={30}
        />
      </Field>
      <Field label="واحد والد" hint="اختیاری">
        <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">— بدون والد (ریشه)</option>
          {unitOptions.map((u) => (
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
