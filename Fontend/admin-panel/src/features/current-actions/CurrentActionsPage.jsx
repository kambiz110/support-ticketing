import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import { useGetCurrentActionsQuery } from '../../app/api'
import { Badge, Card, Empty, ErrorAlert, InfoAlert, Spinner } from '../../components/ui'
import { Icon } from '../../components/icons'
import { PRIORITY } from '../../lib/statusMaps'
import { formatNumber, formatPercent } from '../../lib/format'
import { ActionDeadline, ActionKindChip, ActionStatusBadge } from './CurrentActionParts'
import { actionLabel, actionPath } from './currentActionUtils'

const MANAGERS = ['SystemAdministrator', 'ITManager']

function initialKindFromSearch(searchParams) {
  const kind = searchParams.get('kind')
  return kind === 'request' || kind === 'task' ? kind : 'all'
}

export default function CurrentActionsPage() {
  const roles = useSelector((state) => state.auth.user?.roles ?? [])
  const [searchParams] = useSearchParams()
  const isManager = roles.some((role) => MANAGERS.includes(role))
  const isSupervisor = !isManager && roles.includes('ITSupervisor')
  const scopeNote = isManager
    ? 'محدوده نمایش: همه درخواست‌ها و وظایف باز در محدوده مدیریتی شما.'
    : isSupervisor
      ? 'محدوده نمایش: کارهای باز خودتان و اعضای فعال گروه‌های شما.'
      : 'محدوده نمایش: درخواست‌ها و وظایف باز ارجاع یا تخصیص‌یافته مستقیم به خودتان.'

  const [kind, setKind] = useState(() => initialKindFromSearch(searchParams))
  const [overdueOnly, setOverdueOnly] = useState(() => searchParams.get('overdue') === '1')
  const [search, setSearch] = useState('')

  const { data, isLoading, isFetching, error, refetch } = useGetCurrentActionsQuery()

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const list = data?.items ?? []
    return list.filter((item) => {
      if (kind !== 'all' && item.kind !== kind) return false
      if (overdueOnly && !item.isOverdue) return false
      if (!term) return true
      const haystack = [
        item.number,
        item.title,
        item.assignedTo ?? '',
        item.requesterName ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(term)
    })
  }, [data, kind, overdueOnly, search])

  const totalCount = data?.totalCount ?? 0
  const requestCount = data?.requestCount ?? 0
  const taskCount = data?.taskCount ?? 0
  const overdueCount = data?.overdueCount ?? 0

  const selectTile = (nextKind, overdue) => {
    setKind(nextKind)
    setOverdueOnly(overdue)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>اقدام‌های جاری</h1>
          <p className="subtitle">
            درخواست‌ها و وظایف باز و تکمیل‌نشده که باید انجام دهید؛ برای شروع کار روی شناسه یا دکمه «انجام دادن» کلیک کنید.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <Icon name="refresh" size={17} className={isFetching ? 'icon-spin' : ''} />
          {isFetching ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی'}
        </button>
      </div>

      <InfoAlert>{scopeNote}</InfoAlert>

      {data ? (
        <div className="action-summary-grid" role="group" aria-label="فیلتر سریع اقدام‌های جاری">
          <button
            type="button"
            className={`action-summary-tile${kind === 'all' && !overdueOnly ? ' is-active' : ''}`}
            aria-pressed={kind === 'all' && !overdueOnly}
            onClick={() => selectTile('all', false)}
          >
            <span className="action-summary-label">کل اقدام‌های باز</span>
            <strong>{formatNumber(totalCount)}</strong>
            <span className="action-summary-note">درخواست و وظیفه در انتظار اقدام</span>
          </button>

          <button
            type="button"
            className={`action-summary-tile is-request${kind === 'request' && !overdueOnly ? ' is-active' : ''}`}
            aria-pressed={kind === 'request' && !overdueOnly}
            onClick={() => selectTile('request', false)}
          >
            <span className="action-summary-label">درخواست‌های باز</span>
            <strong>{formatNumber(requestCount)}</strong>
            <span className="action-summary-note">در انتظار بررسی، ارجاع یا انجام</span>
          </button>

          <button
            type="button"
            className={`action-summary-tile is-task${kind === 'task' && !overdueOnly ? ' is-active' : ''}`}
            aria-pressed={kind === 'task' && !overdueOnly}
            onClick={() => selectTile('task', false)}
          >
            <span className="action-summary-label">وظایف باز</span>
            <strong>{formatNumber(taskCount)}</strong>
            <span className="action-summary-note">تخصیص‌یافته یا در جریان</span>
          </button>

          <button
            type="button"
            className={`action-summary-tile is-danger${overdueOnly ? ' is-active' : ''}`}
            aria-pressed={overdueOnly}
            onClick={() => selectTile('all', true)}
          >
            <span className="action-summary-label">عقب‌افتاده</span>
            <strong>{formatNumber(overdueCount)}</strong>
            <span className="action-summary-note">مهلت آن‌ها گذشته است</span>
          </button>
        </div>
      ) : null}

      <Card>
        <div className="toolbar">
          <div className="search-field">
            <Icon name="search" size={17} />
            <input
              placeholder="جست‌وجو در شناسه، عنوان، مسئول یا درخواست‌دهنده…"
              aria-label="جست‌وجو در اقدام‌های جاری"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <label className="switch">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(event) => setOverdueOnly(event.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
            <span>فقط موارد عقب‌افتاده</span>
          </label>
        </div>

        <ErrorAlert error={error} />

        {isLoading ? (
          <Spinner />
        ) : filtered.length ? (
          <div className="table-wrap">
            <table className="data current-actions-table">
              <thead>
                <tr>
                  <th>نوع</th>
                  <th>شناسه</th>
                  <th>عنوان</th>
                  <th>وضعیت</th>
                  <th>اولویت</th>
                  <th>مسئول</th>
                  <th>درخواست‌دهنده</th>
                  <th>مهلت</th>
                  <th>پیشرفت</th>
                 
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const completion = Math.max(
                    0,
                    Math.min(100, Number(item.completionPercentage ?? 0)),
                  )
                  return (
                    <tr
                      key={`${item.kind}-${item.id}`}
                      className={item.isOverdue ? 'row-overdue' : ''}
                    >
                      <td>
                        <ActionKindChip kind={item.kind} />
                      </td>
                      <td>
                        <Link
                          to={actionPath(item)}
                          className="chip chip-primary current-action-link"
                          aria-label={`باز کردن ${actionLabel(item)} ${item.number}`}
                        >
                          <span>{item.number}</span>
                          <Icon name="openLink" size={14} />
                        </Link>
                      </td>
                      <td className="wrap">
                        <Link to={actionPath(item)} className="action-title">
                          {item.title}
                        </Link>
                        {item.kind === 'task' && item.relatedRequestId ? (
                          <div>
                            <Link
                              className="small action-related-link"
                              to={`/requests/${item.relatedRequestId}`}
                            >
                             
                            </Link>
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <ActionStatusBadge item={item} />
                      </td>
                      <td>
                        <Badge map={PRIORITY} value={item.priority} />
                      </td>
                      <td>
                        {item.assignedTo ? (
                          <span className="chip chip-tertiary">{item.assignedTo}</span>
                        ) : (
                          <span className="muted">بدون مسئول</span>
                        )}
                      </td>
                      <td>
                        {item.requesterName ? (
                          item.requesterName
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <ActionDeadline item={item} />
                      </td>
                      <td>
                        {item.kind === 'task' ? (
                          <div className="action-progress">
                            <span className="small">{formatPercent(item.completionPercentage ?? 0)}</span>
                            <div className="progress" aria-hidden="true">
                              <span style={{ width: `${completion}%` }} />
                            </div>
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>
            {totalCount === 0
              ? 'اقدام بازی برای شما ثبت نشده است؛ همه کارها به‌روز هستند.'
              : 'موردی مطابق فیلترهای انتخابی یافت نشد.'}
          </Empty>
        )}
      </Card>
    </>
  )
}
