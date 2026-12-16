import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  useCreateRequestMutation,
  useGetCategoriesQuery,
  useGetRequestsQuery,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Badge, Card, ErrorAlert, Empty, Field, InfoAlert, Modal, Pagination, Spinner } from '../../components/ui'
import PersianDatePicker from '../../components/PersianDatePicker'
import { PRIORITY, REQUEST_STATUS } from '../../lib/statusMaps'
import { formatDate } from '../../lib/format'

const PAGE_SIZE = 10
const MANAGERS = ['SystemAdministrator', 'ITManager']

const EMPTY_FORM = {
  subject: '',
  description: '',
  serviceCategoryId: '',
  serviceTypeId: '',
  priority: '2',
  requiredDate: '',
}

function SvgIcon({ path, className = 'icon' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className={className} aria-hidden="true" focusable="false">
      <path fill="currentColor" d={path} />
    </svg>
  )
}

const ICONS = {
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  filter: 'M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z',
  search:
    'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  requestDoc:
    'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  category:
    'M12 2l-5.5 9h11L12 2zm0 3.84L13.93 9h-3.87L12 5.84zM17.5 13c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5-2.01-4.5-4.5-4.5zm0 7c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5zM3 21.5h8v-8H3v8zm2-6h4v4H5v-4z',
  serviceType:
    'M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z',
  flag: 'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  calendar:
    'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z',
  orgUnit:
    'M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10z',
  notes:
    'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  openLink:
    'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  close:
    'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
}

export default function RequestsPage() {
  const roles = useSelector((state) => state.auth.user?.roles ?? [])
  const isManager = useSelector((state) => selectHasRole(state, MANAGERS))
  const isSupervisor = roles.includes('ITSupervisor')
  const isExpert = roles.includes('ITExpert')
  const scopeNote = isManager
    ? null
    : isSupervisor
      ? 'محدوده نمایش شما: درخواست‌های خودتان و درخواست‌های ارجاع‌شده به گروه‌ها و اعضای گروه شما.'
      : isExpert
        ? 'محدوده نمایش شما: فقط درخواست‌های ثبت‌شده توسط خودتان یا ارجاع‌شده مستقیم به خودتان.'
        : 'محدوده نمایش شما: فقط درخواست‌های ثبت‌شده توسط خودتان.'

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
          <SvgIcon path={ICONS.plus} />
          ثبت درخواست جدید
        </button>
      </div>

      {scopeNote ? <InfoAlert>{scopeNote}</InfoAlert> : null}

      <Card>
        <div className="toolbar">
          <div className="row" style={{ gap: 8 }}>
            <SvgIcon path={ICONS.filter} className="icon field-icon" />
            <select
              aria-label="فیلتر وضعیت درخواست"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">همه وضعیت‌ها</option>
              {Object.entries(REQUEST_STATUS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <div className="search-field">
            <SvgIcon path={ICONS.search} />
            <input
              placeholder="جست‌وجو در شماره یا موضوع درخواست…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(event) => {
                setOnlyMine(event.target.checked)
                setPage(1)
              }}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>فقط درخواست‌های من</span>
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
                    <th>دسته / نوع خدمت</th>
                    <th>درخواست‌دهنده</th>
                    <th>واحد سازمانی</th>
                    <th>وضعیت</th>
                    <th>اولویت</th>
                    <th>مسئول فعلی</th>
                    <th>تاریخ ثبت</th>
                    <th>تاریخ حضور</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link
                          to={`/requests/${item.id}`}
                          className="chip chip-primary"
                          style={{ textDecoration: 'none' }}
                        >
                          <span>{item.requestNumber}</span>
                          <SvgIcon path={ICONS.openLink} />
                        </Link>
                      </td>
                      <td className="wrap">
                        <div style={{ fontWeight: 500 }}>{item.subject}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{item.serviceCategoryName}</div>
                        <div className="small muted">{item.serviceTypeName}</div>
                      </td>
                      <td>
                        <div className="user-cell">
                          <span className="avatar avatar-sm" aria-hidden="true">
                            {item.requesterName?.charAt(0) ?? '؟'}
                          </span>
                          <span className="user-cell-name">{item.requesterName}</span>
                        </div>
                      </td>
                      <td>
                        <span className="chip chip-muted">
                          <SvgIcon path={ICONS.orgUnit} />
                          <span>{item.organizationalUnitName}</span>
                        </span>
                      </td>
                      <td>
                        <Badge map={REQUEST_STATUS} value={item.status} />
                      </td>
                      <td>
                        <Badge map={PRIORITY} value={item.priority} />
                      </td>
                      <td>
                        {item.currentAssigneeName ? (
                          <span className="chip chip-tertiary">{item.currentAssigneeName}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{formatDate(item.requestedAt)}</td>
                      <td>
                        {item.visitDate ? (
                          <span>{formatDate(item.visitDate)}</span>
                        ) : (
                          <span className="chip chip-warning" style={{ fontSize: '0.8em' }}>
                            در انتظار
                          </span>
                        )}
                      </td>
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

      {showCreate ? <CreateRequestModal onClose={() => setShowCreate(false)} /> : null}
    </>
  )
}

function CreateRequestModal({ onClose }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [message, setMessage] = useState('')
  const [createRequest, { isLoading }] = useCreateRequestMutation()
  const categories = useGetCategoriesQuery({ includeTypes: true, isActive: true })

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
        requiredDate: form.requiredDate || null,
      }).unwrap()
      onClose()
    } catch (err) {
      setMessage(err?.data?.detail ?? 'ثبت درخواست انجام نشد.')
    }
  }

  return (
    <Modal title="ثبت درخواست خدمت" onClose={onClose}>
      {message ? (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {message}
        </div>
      ) : null}

      <form onSubmit={submit}>
        <div className="form-section">
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.requestDoc} />
            </span>
            <div>
              <h3>مشخصات و طبقه‌بندی خدمت</h3>
              <p className="small muted">موضوع درخواست، دسته‌بندی خدمت، اولویت و زمان مورد نیاز را انتخاب کنید</p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.requestDoc} className="icon field-icon" />
                <span>موضوع درخواست</span>
              </>
            }
          >
            <input
              value={form.subject}
              onChange={(e) => update('subject', e.target.value)}
              placeholder="مثال : خرابی پرینتر HP P 1102"
              required
            />
          </Field>

          <div className="form-grid">
            <Field
              label={
                <>
                  <SvgIcon path={ICONS.category} className="icon field-icon" />
                  <span>دسته‌بندی خدمت</span>
                </>
              }
            >
              <select
                value={form.serviceCategoryId}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    serviceCategoryId: e.target.value,
                    serviceTypeId: '',
                  }))
                }
                required
              >
                <option value="">انتخاب دسته‌بندی…</option>
                {(categories.data ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.serviceType} className="icon field-icon" />
                  <span>نوع خدمت</span>
                </>
              }
            >
              <select
                value={form.serviceTypeId}
                onChange={(e) => update('serviceTypeId', e.target.value)}
                required
                disabled={!selectedCategory}
              >
                <option value="">
                  {selectedCategory ? 'انتخاب نوع خدمت…' : 'ابتدا دسته‌بندی را انتخاب کنید'}
                </option>
                {(selectedCategory?.types ?? []).map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.flag} className="icon field-icon" />
                  <span>اولویت</span>
                </>
              }
            >
              <select value={form.priority} onChange={(e) => update('priority', e.target.value)}>
                {Object.entries(PRIORITY).map(([value, meta]) => (
                  <option key={value} value={value}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={
                <>
                  <SvgIcon path={ICONS.calendar} className="icon field-icon" />
                  <span>تاریخ مورد نیاز (اختیاری)</span>
                </>
              }
            >
              <PersianDatePicker
                value={form.requiredDate}
                onChange={(value) => update('requiredDate', value)}
              />
            </Field>
          </div>
        </div>

        <div className="form-section" style={{ marginBottom: 0 }}>
          <div className="form-section-head">
            <span className="form-section-icon">
              <SvgIcon path={ICONS.notes} />
            </span>
            <div>
              <h3>شرح درخواست</h3>
              <p className="small muted">جزئیات فنی، محل استقرار یا شماره تماس داخلی را برای رسیدگی سریع‌تر بنویسید</p>
            </div>
          </div>

          <Field
            label={
              <>
                <SvgIcon path={ICONS.notes} className="icon field-icon" />
                <span>توضیحات کامل</span>
              </>
            }
            style={{ marginBottom: 0 }}
          >
            <textarea
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              placeholder="شرح دقیق مشکل یا خدمت مورد نیاز خود را وارد کنید…"
              required
            />
          </Field>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <SvgIcon path={ICONS.close} />
            انصراف
          </button>
          <button type="submit" className="btn" disabled={isLoading}>
            <SvgIcon path={ICONS.plus} />
            {isLoading ? 'در حال ثبت…' : 'ثبت درخواست'}
          </button>
        </div>
      </form>
    </Modal>
  )
}