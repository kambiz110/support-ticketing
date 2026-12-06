import { useState } from 'react'
import { useGetSkillsQuery, useCreateSkillMutation, useUpdateSkillMutation } from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'

export default function SkillsPage() {
  const [includeInactive] = useState(false)
  const [, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const { data: skills, isLoading, refetch } = useGetSkillsQuery(includeInactive)
  const create = useCreateSkillMutation()
  const update = useUpdateSkillMutation()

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
  const openEdit = (skill) => {
    setEditing(skill)
    setModalOpen(true)
  }

  return (
    <div className="grid">
      <Card
        title="تخصص‌ها"
        action={<button className="btn" onClick={openCreate}>ایجاد تخصص</button>}
      >
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>نام</th>
                <th>توضیحات</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="4" className="muted">در حال بارگذاری…</td></tr>
              ) : skills?.length === 0 ? (
                <tr><td colSpan="4" className="muted">هیچ تخصصی در دسترس نیست.</td></tr>
              ) : skills?.map((s) => (
                <tr key={s.Id}>
                  <td style={{ fontWeight: 500 }}>{s.Name}</td>
                  <td className="small wrap">{s.Description ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${s.IsActive ? 'success' : 'warning'}`}>
                      {s.IsActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(s)}>ویرایش</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        title={editing ? 'ویرایش تخصص' : 'ایجاد تخصص'}
        onClose={() => setModalOpen(false)}
      >
        <SaveForm editing={editing} onSave={handleSave} onCancel={() => setModalOpen(false)} />
      </Modal>
    </div>
  )
}

function SaveForm({ editing, onSave, onCancel }) {
  const [name, setName] = useState(editing?.Name ?? '')
  const [description, setDescription] = useState(editing?.Description ?? '')
  const [isActive, setIsActive] = useState(editing?.IsActive ?? true)

  const invalid = !name.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({ Name: name.trim(), Description: description.trim(), IsActive: isActive })
  }

  return (
    <form onSubmit={submit}>
      <Field label="نام تخصص" hint="الزامی">
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="توضیحات">
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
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
