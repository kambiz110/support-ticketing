import { Link } from 'react-router-dom'
import { useGetCurrentActionsQuery } from '../../app/api'
import { Card, ErrorAlert, Spinner } from '../../components/ui'
import { Icon } from '../../components/icons'
import { formatDate, formatNumber } from '../../lib/format'
import { ActionKindChip, ActionStatusBadge } from './CurrentActionParts'
import { actionLabel, actionPath } from './currentActionUtils'

export default function CurrentActionsDashboardCard() {
  const { data, isLoading, error } = useGetCurrentActionsQuery({ take: 5 })
  const items = data?.items ?? []

  return (
    <Card
      title="اقدام‌های جاری"
      action={
        <Link className="btn btn-soft btn-sm" to="/current-actions">
          <Icon name="checklist" size={15} />
          مشاهده همه اقدام‌ها
        </Link>
      }
    >
      {isLoading ? (
        <Spinner />
      ) : error ? (
        <ErrorAlert error={error} />
      ) : (
        <>
          <div className="current-actions-summary">
            <Link className="current-actions-summary-tile" to="/current-actions">
              <span className="small muted">کل اقدام‌های باز</span>
              <strong>{formatNumber(data?.totalCount ?? 0)}</strong>
              <span className="small muted">درخواست و وظیفه در انتظار اقدام</span>
            </Link>
            <Link className="current-actions-summary-tile is-request" to="/current-actions?kind=request">
              <span className="small muted">درخواست‌های باز</span>
              <strong>{formatNumber(data?.requestCount ?? 0)}</strong>
              <span className="small muted">نیازمند بررسی یا انجام</span>
            </Link>
            <Link className="current-actions-summary-tile is-task" to="/current-actions?kind=task">
              <span className="small muted">وظایف باز</span>
              <strong>{formatNumber(data?.taskCount ?? 0)}</strong>
              <span className="small muted">تخصیص‌یافته یا در جریان</span>
            </Link>
            <Link className="current-actions-summary-tile is-danger" to="/current-actions?overdue=1">
              <span className="small muted">عقب‌افتاده</span>
              <strong>{formatNumber(data?.overdueCount ?? 0)}</strong>
              <span className="small muted">گذشته از مهلت</span>
            </Link>
          </div>

          {items.length ? (
            <div className="current-actions-preview" aria-label="پیش‌نمایش اقدام‌های جاری">
              {items.map((item) => (
                <Link
                  key={`${item.kind}-${item.id}`}
                  to={actionPath(item)}
                  className={`current-action-preview-item${item.isOverdue ? ' is-overdue' : ''}`}
                  aria-label={`باز کردن ${actionLabel(item)} ${item.number}: ${item.title}`}
                >
                  <span className="current-action-preview-icon" aria-hidden="true">
                    <Icon name={item.kind === 'task' ? 'checklist' : 'inbox'} size={18} />
                  </span>
                  <span className="current-action-preview-main">
                    <span className="current-action-preview-head">
                      <span className="current-action-preview-number">{item.number}</span>
                      <ActionKindChip kind={item.kind} />
                      <ActionStatusBadge item={item} />
                    </span>
                    <span className="current-action-preview-title">{item.title}</span>
                  </span>
                  <span className="current-action-preview-meta">
                    {item.dueDate ? (
                      <span className={item.isOverdue ? 'current-action-overdue-text' : 'muted'}>
                        {formatDate(item.dueDate)}
                      </span>
                    ) : (
                      <span className="muted">بدون مهلت</span>
                    )}
                    {item.isOverdue ? <span className="deadline-chip is-overdue">عقب‌افتاده</span> : null}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">اقدام بازی ندارید؛ همه کارها به‌روز هستند.</div>
          )}
        </>
      )}
    </Card>
  )
}
