import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useCreateRequestMutation,
  useGetCategoriesQuery,
  useGetRequestsQuery,
} from '../../app/api'
import { Badge, Card, ErrorAlert, Empty, Field, Modal, Pagination, Spinner } from '../../components/ui'
import { PRIORITY, REQUEST_STATUS } from '../../lib/statusMaps'
import { formatDate } from '../../lib/format'

const PAGE_SIZE = 10

const EMPTY_FORM = {
  subject: '',
  description: '',
  serviceCategoryId: '',
  serviceTypeId: '',
  priority: '2',
  requiredDate: '',
}

export default function RequestsPage() {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  const query = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      status: status || undefined,
      search: search || undefined,
      onlyMine: onlyMine || undefined,
    }),
    [page, status, search, onlyMine],
  )

  const { data, isLoading, error } = useGetRequestsQuery(query)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>درخواست‌های خدمت</h1>
          <p className="subtitle">ثبت، پیگیری و ارجاع درخواست‌های واحدهای سازمانی</p>
        </div>
        <button type="button" className="btn" onClick={() => setShowCreate(true)}>
          ثبت درخواست جدید
        </button>
      </div>

      <Card>
        <div className="row" style={{ marginBottom: 14 }}>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} style={{ maxWidth: 200 }}>
            <option value="">همه وضعیت‌ها</option>
            {Object.entries(REQUEST_STATUS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>

          <input
            placeholder="جست‌وجو در شماره یا موضوع"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1) }}
            style={{ maxWidth: 280 }}
          />

          <label className="row small" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(event) => { setOnlyMine(event.target.checked); setPage(1) }}
              style={{ width: 'auto' }}
            />
            فقط درخواست‌های من
          </label>
        </div>

        <ErrorAlert error={error} />

        {isLoading ? (
          <Spinner />
        ) : data?.items?.length ? (
          <>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>شماره</th>
                    <th>موضوع</th>
                    <th>دسته / نوع</th>
                    <th>درخواست‌دهنده</th>
                    <th>واحد</th>
                    <th>وضعیت</th>
                    <th>اولویت</th>
                    <th>مسئول فعلی</th>
                    <th>تاریخ ثبت</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link to={`/requests/${item.id}`}>{item.requestNumber}</Link>
                      </td>
                      <td className="wrap">{item.subject}</td>
                      <td>
                        {item.serviceCategoryName}
                        <div className="small muted">{item.serviceTypeName}</div>
                      </td>
                      <td>{item.requesterName}</td>
                      <td>{item.organizationalUnitName}</td>
                      <td>
                        <Badge map={REQUEST_STATUS} value={item.status} />
                      </td>
                      <td>
                        <Badge map={PRIORITY} value={item.priority} />
                      </td>
                      <td>{item.currentAssigneeName || '—'}</td>
                      <td>{formatDate(item.requestedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} totalCount={data.totalCount} onChange={setPage} />
          </>
        ) : (
          <Empty>درخواستی مطابق فیلترهای انتخابی یافت نشد.</Empty>
        )}
      </Card>

      {showCreate ? (
        <CreateRequestModal onClose={() => setShowCreate(false)} />
      ) : null}
    </>
  )
}

function CreateRequestModal({ onClose }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [message, setMessage] = useState('')
  const [createRequest, { isLoading }] = useCreateRequestMutation()
  const categories = useGetCategoriesQuery({ includeTypes: true })

  const selectedCategory = categories.data?.find((c) => c.id === form.serviceCategoryId)

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      await createRequest({
        subject: form.subject,
        description: form.description,
        serviceCategoryId: form.serviceCategoryId,
        serviceTypeId: form.serviceTypeId,
        priority: Number(form.priority),
        requiredDate: form.requiredDate ? new Date(form.requiredDate).toISOString() : null,
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت درخواست انجام نشد.')
    }
  }

  return (
    <Modal title="ثبت درخواست خدمت" onClose={onClose}>
      {message ? <div className="alert alert-error" style={{ marginBottom: 14 }}>{message}</div> : null}
      <form onSubmit={submit}>
        <Field label="موضوع">
          <input value={form.subject} onChange={(e) => update('subject', e.target.value)} required />
        </Field>

        <div className="grid grid-2">
          <Field label="دسته‌بندی خدمت">
            <select
              value={form.serviceCategoryId}
              onChange={(e) => setForm((prev) => ({ ...prev, serviceCategoryId: e.target.value, serviceTypeId: '' }))}
              required
            >
              <option value="">انتخاب کنید…</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="نوع خدمت">
            <select
              value={form.serviceTypeId}
              onChange={(e) => update('serviceTypeId', e.target.value)}
              required
              disabled={!selectedCategory}
            >
              <option value="">انتخاب کنید…</option>
              {(selectedCategory?.types ?? []).map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-2">
          <Field label="اولویت">
            <select value={form.priority} onChange={(e) => update('priority', e.target.value)}>
              {Object.entries(PRIORITY).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="تاریخ مورد نیاز (اختیاری)">
            <input type="date" value={form.requiredDate} onChange={(e) => update('requiredDate', e.target.value)} />
          </Field>
        </div>

        <Field label="شرح درخواست">
          <textarea value={form.description} onChange={(e) => update('description', e.target.value)} required />
        </Field>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            {isLoading ? 'در حال ثبت…' : 'ثبت درخواست'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
