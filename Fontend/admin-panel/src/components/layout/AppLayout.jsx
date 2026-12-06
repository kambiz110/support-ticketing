import { useDispatch, useSelector } from 'react-redux'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearCredentials, selectRoles } from '../../features/auth/authSlice'
import { ROLE_LABELS } from '../../lib/statusMaps'

const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']

const NAV = [
  { to: '/', label: 'داشبورد', icon: '◧', end: true, roles: null },
  { to: '/requests', label: 'درخواست‌های خدمت', icon: '▤', roles: null },
  { to: '/tasks', label: 'وظایف', icon: '◈', roles: STAFF },
  { to: '/work-logs', label: 'گزارش کارکرد', icon: '◷', roles: STAFF },
  { to: '/reports', label: 'گزارش‌های مدیریتی', icon: '◔', roles: STAFF },
]

export default function AppLayout() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  const roles = useSelector(selectRoles)

  const canSee = (item) => !item.roles || roles.some((role) => item.roles.includes(role))

  const logout = () => {
    dispatch(clearCredentials())
    navigate('/login', { replace: true })
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">IT</span>
          <div>
            <strong>فناوری اطلاعات</strong>
            <small>سامانه درخواست و وظایف</small>
          </div>
        </div>

        <nav style={{ display: 'grid', gap: 6 }}>
          {NAV.filter(canSee).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          نسخه ۱٫۰ — سامانه داخلی
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="small muted">
            {roles.map((role) => ROLE_LABELS[role] ?? role).join(' • ') || 'کاربر سامانه'}
          </div>
          <div className="row">
            <div className="topbar-user">
              <span className="avatar">{user?.fullName?.charAt(0) ?? '؟'}</span>
              <span>{user?.fullName}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
              خروج
            </button>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

