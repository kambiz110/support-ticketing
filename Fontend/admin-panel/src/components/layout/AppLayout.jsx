import { useDispatch, useSelector } from 'react-redux'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearCredentials, selectRoles } from '../../features/auth/authSlice'
import { ROLE_LABELS } from '../../lib/statusMaps'

const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']

function Icon({ path }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  )
}

const ICONS = {
  dashboard: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  requests:
    'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  tasks:
    'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.4-1.4L10 14.2l7.6-7.6L19 8l-9 9z',
  worklogs:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  reports: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  users: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  logout:
    'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
}

const NAV = [
  { to: '/', label: 'داشبورد', icon: 'dashboard', end: true, roles: null },
  { to: '/requests', label: 'درخواست‌های خدمت', icon: 'requests', roles: null },
  { to: '/tasks', label: 'وظایف', icon: 'tasks', roles: STAFF },
  { to: '/work-logs', label: 'گزارش کارکرد', icon: 'worklogs', roles: STAFF },
  { to: '/reports', label: 'گزارش‌های مدیریتی', icon: 'reports', roles: STAFF },
  { to: '/org-units', label: 'واحدهای سازمانی', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/positions', label: 'جایگاه‌ها', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/skills', label: 'مهارت‌ها', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/teams', label: 'تیم‌ها', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/users', label: 'کاربران', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/roles', label: 'نقش‌ها و دسترسی', icon: 'users', roles: ['SystemAdministrator'] },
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
          <span className="brand-mark" aria-hidden="true">
            IT
          </span>
          <div>
            <strong>فناوری اطلاعات</strong>
            <small>سامانه درخواست و وظایف</small>
          </div>
        </div>

        <nav className="nav-list" aria-label="منوی اصلی">
          {NAV.filter(canSee).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon path={ICONS[item.icon]} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">نسخه ۱٫۰ — سامانه داخلی اداره فناوری اطلاعات</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="small muted">
            {roles.map((role) => ROLE_LABELS[role] ?? role).join(' • ') || 'کاربر سامانه'}
          </div>
          <div className="row">
            <div className="topbar-user">
              <span className="avatar" aria-hidden="true">
                {user?.fullName?.charAt(0) ?? '؟'}
              </span>
              <span>{user?.fullName}</span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
              <Icon path={ICONS.logout} />
              خروج
            </button>
          </div>
        </header>

        <main className="content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
