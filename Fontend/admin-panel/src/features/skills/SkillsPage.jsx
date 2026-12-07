import { useState } from 'react'
import {
  useGetSkillsQuery,
  useCreateSkillMutation,
  useUpdateSkillMutation,
  useDeleteSkillMutation,
} from '../../app/api'
import { Card, Modal, Field } from '../../components/ui'

export default function SkillsPage() {
  const [includeInactive, setIncludeInactive] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const { data: skills, isLoading, refetch } = useGetSkillsQuery(includeInactive)
  const create = useCreateSkillMutation()
  const update = useUpdateSkillMutation()
  const remove = useDeleteSkillMutation()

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
  const openEdit = (skill) => {
    setEditing(skill)
    setModalOpen(true)
  }
  const handleDelete = async (skill) => {
    if (!confirm(`تخصص «${skill.name}» غیرفعال شود؟`)) return
    await remove.mutate(skill.id)
    refetch()
  }

  return (
    <div className="grid">
      <Card
        title="تخصص‌ها"
        action={<button className="btn" onClick={openCreate}>ایجاد تخصص</button>}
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
                <tr key={s.id}>
                  <td style={{ fontWeight: 500 }}>{s.name}</td>
                  <td className="small wrap">{s.description ?? '—'}</td>
                  <td>
                    <span className={`badge badge-${s.isActive ? 'success' : 'warning'}`}>
                      {s.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(s)}>ویرایش</button>
                      {s.isActive && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(s)}>حذف</button>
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
          title={editing ? 'ویرایش تخصص' : 'ایجاد تخصص'}
          onClose={() => setModalOpen(false)}
        >
          <SaveForm
            key={editing?.id ?? 'new'}
            editing={editing}
            onSave={handleSave}
            onCancel={() => setModalOpen(false)}
          />
        </Modal>
      )}
    </div>
  )
}

function SaveForm({ editing, onSave, onCancel }) {
  const [name, setName] = useState(editing?.name ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [isActive, setIsActive] = useState(editing?.isActive ?? true)

  const invalid = !name.trim()
  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    await onSave({ name: name.trim(), description: description.trim() || null, isActive })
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
