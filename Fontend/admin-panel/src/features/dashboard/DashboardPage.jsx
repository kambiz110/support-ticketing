import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import {
  useGetRequestsQuery,
  useGetSummaryQuery,
  useGetWorkloadQuery,
} from '../../app/api'
import { selectHasRole } from '../auth/authSlice'
import { Card, ErrorAlert, Spinner, Stat, Badge } from '../../components/ui'
import { PRIORITY, REQUEST_STATUS } from '../../lib/statusMaps'
import { formatDate, formatNumber, formatHours } from '../../lib/format'

const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']
const SUPERVISORS = ['SystemAdministrator', 'ITManager', 'ITSupervisor']

export default function DashboardPage() {
  const user = useSelector((state) => state.auth.user)
  const isStaff = useSelector((state) => selectHasRole(state, STAFF))
  const canSeeWorkload = useSelector((state) => selectHasRole(state, SUPERVISORS))

  const summary = useGetSummaryQuery()
  const requests = useGetRequestsQuery({ page: 1, pageSize: 5 })
  const workload = useGetWorkloadQuery(undefined, { skip: !canSeeWorkload })

  if (summary.isLoading) return <Spinner />
  if (summary.error) return <ErrorAlert error={summary.error} />

  const s = summary.data

  return (
    <>
      <div className="page-head">
        <div>
          <h1>داشبورد</h1>
          <p className="subtitle">
            {user?.fullName} — نمایی از وضعیت درخواست‌ها، وظایف و نفرساعت
          </p>
        </div>
        <Link className="btn btn-soft" to="/requests">
          کارتابل درخواست‌ها
        </Link>
      </div>

      {isStaff ? (
        <div className="grid grid-4">
          <Stat label="در انتظار بررسی" value={formatNumber(s.newRequests + s.awaitingReview)} note="درخواست‌های ارسال‌شده" />
          <Stat label="در انتظار ارجاع" value={formatNumber(s.awaitingAssignment)} note="تأییدشده و بدون مسئول" />
          <Stat label="در حال انجام" value={formatNumber(s.inProgressRequests)} note="ارجاع‌شده، در جریان یا متوقف" />
          <Stat label="عقب‌افتاده" value={formatNumber(s.overdueRequests)} note="تاریخ مورد نیاز گذشته" />
        </div>
      ) : (
        <div className="grid grid-3">
          <Stat label="درخواست‌های باز من" value={formatNumber(s.myOpenRequests)} />
          <Stat label="در انتظار اطلاعات" value={formatNumber(s.awaitingReview)} />
          <Stat label="بسته‌شده" value="—" note="از کارتابل درخواست‌ها قابل مشاهده است" />
        </div>
      )}

      <div className="grid grid-4">
        <Stat label="وظایف فعال" value={formatNumber(s.activeTasks)} note={`از ${formatNumber(s.activeTasks + s.completedTasks)} وظیفه`} />
        <Stat label="وظایف من" value={formatNumber(s.myActiveTasks)} note={`عقب‌افتاده: ${formatNumber(s.myOverdueTasks)}`} />
        <Stat label="گزارش کارکرد در انتظار تأیید" value={formatNumber(isStaff ? s.pendingWorkLogs : s.myPendingWorkLogs)} />
        <Stat
          label="نفرساعت"
          value={formatHours(s.approvedHours)}
          note={`برنامه‌ریزی: ${formatHours(s.plannedHours)} — در انتظار تأیید: ${formatHours(s.pendingApprovalHours)}`}
        />
      </div>

      <div className="grid grid-2">
        <Card
          title="آخرین درخواست‌ها"
          action={
            <Link className="btn btn-ghost btn-sm" to="/requests">
              همه
            </Link>
          }
        >
          {requests.isLoading ? (
            <Spinner />
          ) : requests.data?.items?.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>شماره</th>
                    <th>موضوع</th>
                    <th>وضعیت</th>
                    <th>اولویت</th>
                    <th>تاریخ</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link to={`/requests/${item.id}`}>{item.requestNumber}</Link>
                      </td>
                      <td className="wrap">{item.subject}</td>
                      <td>
                        <Badge map={REQUEST_STATUS} value={item.status} />
                      </td>
                      <td>
                        <Badge map={PRIORITY} value={item.priority} />
                      </td>
                      <td>{formatDate(item.requestedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">درخواستی ثبت نشده است.</div>
          )}
        </Card>

        <Card title="بار کاری">
          {!canSeeWorkload ? (
            <div className="empty">این بخش برای مدیران و سرپرستان نمایش داده می‌شود.</div>
          ) : workload.isLoading ? (
            <Spinner />
          ) : workload.data?.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>نام</th>
                    <th>وظایف فعال</th>
                    <th>عقب‌افتاده</th>
                    <th>ساعت تأییدشده</th>
                  </tr>
                </thead>
                <tbody>
                  {workload.data.map((row) => (
                    <tr key={`${row.userId ?? row.teamId}`}>
                      <td>{row.name}</td>
                      <td>{formatNumber(row.activeTasks)}</td>
                      <td>{formatNumber(row.overdueTasks)}</td>
                      <td>{formatHours(row.approvedHours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">داده‌ای برای نمایش وجود ندارد.</div>
          )}
        </Card>
      </div>
    </>
  )
}
