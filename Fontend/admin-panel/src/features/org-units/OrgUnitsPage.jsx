import { useState } from 'react'
import { useGetUnitsQuery, useCreateOrgUnitMutation, useUpdateOrgUnitMutation } from '../../app/api'
import { Card, Modal, Field, Badge } from '../../components/ui'
import { OrgUnitTree } from '../../components/OrgUnitTree'

export default function OrgUnitsPage() {
  const [, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)

  const { data: units, isLoading, refetch } = useGetUnitsQuery()
  const create = useCreateOrgUnitMutation()
  const update = useUpdateOrgUnitMutation()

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
  const openEdit = (unit) => {
    setEditing(unit)
    setModalOpen(true)
  }

  const tree = (units?.map((u) => ({ ...u })) ?? [])
  const selectedUnit = selected ?? editing

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
      <Card title="واحدهای سازمانی" action={<button className="btn" onClick={openCreate}>ایجاد واحد</button>}>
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
              ) : tree.length === 0 ? (
                <tr><td colSpan="5" className="muted">هیچ واحدی در دسترس نیست.</td></tr>
              ) : tree.map((u) => (
                <tr key={u.Id}>
                  <td><Badge map={{ IsActive: u.IsActive ? 'success' : 'warning' }} value={u.IsActive ? 'فعال' : 'غیرفعال'} /></td>
                  <td>{u.Name}</td>
                  <td className="muted">{u.ParentId ? 'دارای والد' : 'ریشه'}</td>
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
      </Card>

      <div className="card">
        <div className="card-head"><h2>درخت واحدها</h2></div>
        <div style={{ padding: 8, background: 'var(--surface-container-low)' }}>
          {isLoading ? (
            <span className="muted">در حال بارگذاری…</span>
          ) : (
            <OrgUnitTree
              units={tree}
              selectedId={selectedUnit?.Id}
              onSelect={(u) => { setSelected(u); setEditing(u); setModalOpen(true) }}
            />
          )}
        </div>
      </div>

      <Modal
        title={editing ? 'ویرایش واحد سازمانی' : 'ایجاد واحد سازمانی'}
        onClose={() => setModalOpen(false)}
      >
        <SaveForm
          editing={editing}
          units={units ?? []}
          onSave={handleSave}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>
    </div>
  )
}

function SaveForm({ editing, units, onSave, onCancel }) {
  const [name, setName] = useState(editing?.Name ?? '')
  const [code, setCode] = useState(editing?.Code ?? '')
  const [parentId, setParentId] = useState(editing?.ParentId ?? null)
  const [isActive, setIsActive] = useState(editing?.IsActive ?? true)

  const invalid = !name.trim() || !code.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({
      Name: name.trim(),
      Code: code.trim().toUpperCase(),
      ParentId: parentId,
      IsActive: isActive,
    })
  }

  const unitOptions = units
    .filter((u) => u.Id !== editing?.Id)
    .map((u) => ({ id: u.Id, label: `${u.Code} — ${u.Name}` }))

  return (
    <form onSubmit={submit}>
      <Field label="نام واحد" hint="الزامی">
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="کد واحد" hint="هر楼盘唯一, 大寫英文字母/اعداد (الزامی)">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
          maxLength={30}
        />
      </Field>
      <Field label="واحد والد" hint="اختیاری">
        <select
          value={parentId ?? ''}
          onChange={(e) => setParentId(e.target.value ? e.target.value : null)}
        >
          <option value="">— بدون والد (ریشه)</option>
          {unitOptions.map((u) => (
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
          <button type="button" className="btn btn-ghost" onClick={onCancel}>انصراف</button>
          <button type="submit" className="btn" disabled={invalid}>ذخیره</button>
        </div>
      </div>
    </form>
  )
}
