import {
  useGetRequestStatsQuery,
  useGetTaskEffortReportQuery,
} from '../../app/api'
import { Card, ErrorAlert, Empty, Spinner, Stat } from '../../components/ui'
import { formatNumber, formatPercent } from '../../lib/format'

export default function ReportsPage() {
  const stats = useGetRequestStatsQuery({})
  const effort = useGetTaskEffortReportQuery()

  if (stats.isLoading) return <Spinner />
  if (stats.error) return <ErrorAlert error={stats.error} />

  const s = stats.data

  return (
    <>
      <div className="page-head">
        <div>
          <h1>گزارش‌های مدیریتی</h1>
          <p className="subtitle">
            آمار درخواست‌ها به تفکیک واحد، دسته و وضعیت و انحراف نفرساعت وظایف
          </p>
        </div>
      </div>

      <div className="grid grid-4">
        <Stat label="کل درخواست‌ها" value={formatNumber(s.totalCount)} />
        <Stat label="باز" value={formatNumber(s.openCount)} />
        <Stat label="بسته‌شده" value={formatNumber(s.closedCount)} />
        <Stat
          label="میانگین زمان حل"
          value={s.averageResolutionHours === null ? '—' : `${formatNumber(s.averageResolutionHours)} ساعت`}
          note={`عقب‌افتاده: ${formatNumber(s.overdueCount)}`}
        />
      </div>

      <div className="grid grid-3">
        <CountTable title="بر اساس واحد سازمانی" rows={s.byUnit} />
        <CountTable title="بر اساس دسته خدمت" rows={s.byCategory} />
        <CountTable title="بر اساس وضعیت" rows={s.byStatus} />
      </div>

      <Card title="انحراف نفرساعت وظایف">
        {effort.isLoading ? (
          <Spinner />
        ) : effort.data?.length ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>شماره</th>
                  <th>عنوان</th>
                  <th>وضعیت</th>
                  <th>تخمین</th>
                  <th>تأییدشده</th>
                  <th>انحراف</th>
                  <th>درصد تکمیل</th>
                </tr>
              </thead>
              <tbody>
                {effort.data.map((row) => (
                  <tr key={row.workTaskId}>
                    <td>{row.taskNumber}</td>
                    <td className="wrap">{row.title}</td>
                    <td>{row.status}</td>
                    <td>{formatNumber(row.estimatedHours)}</td>
                    <td>{formatNumber(row.approvedHours)}</td>
                    <td style={{ color: (row.deviationPercent ?? 0) > 0 ? 'var(--danger)' : 'var(--success)' }}>
                      {formatPercent(row.deviationPercent)}
                    </td>
                    <td>{formatPercent(row.completionPercentage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>داده‌ای برای نمایش وجود ندارد.</Empty>
        )}
      </Card>

      <p className="small muted">
        این شاخص‌ها صرفاً ابزار تحلیل هستند؛ قضاوت درباره کیفیت کار افراد باید با در نظر گرفتن
        پیچیدگی، نوع کار و شرایط زمانی انجام شود.
      </p>
    </>
  )
}

function CountTable({ title, rows }) {
  return (
    <Card title={title}>
      {rows.length === 0 ? (
        <div className="empty">داده‌ای وجود ندارد.</div>
      ) : (
        <table className="data">
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>{row.key}</td>
                <td style={{ textAlign: 'left' }}>{formatNumber(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}
