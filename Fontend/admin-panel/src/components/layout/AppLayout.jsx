import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { clearCredentials, selectRoles } from '../../features/auth/authSlice'
import ProfileModal from '../../features/profile/ProfileModal'
import { ROLE_LABELS } from '../../lib/statusMaps'

const STAFF = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert', 'Auditor']
const REPORT_ROLES = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert']
const IT_ROLES = ['SystemAdministrator', 'ITManager', 'ITSupervisor', 'ITExpert']
const THEME_STORAGE_KEY = 'it-portal-theme'

function Icon({ path }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  )
}

const ICONS = {
  dashboard: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  currentActions:
    'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
  requests:
    'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  tasks:
    'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.4-1.4L10 14.2l7.6-7.6L19 8l-9 9z',
  worklogs:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  reports: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  orgUnits:
    'M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z',
  positions:
    'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
  skills:
    'M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z',
  teams:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  catalog:
    'M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z',
  users:
    'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  roles:
    'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z',
  sun:
    'M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0 .39-.39.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z',
  moon:
    'M12.34 2.02c-5.59-.2-10.12 4.33-9.92 9.92.18 5.14 4.35 9.31 9.49 9.49 3.73.13 7.06-1.66 8.95-4.47.3-.45-.11-1.03-.62-.85-.96.34-2.01.52-3.11.48-4.73-.17-8.57-4.01-8.74-8.74-.04-1.1.14-2.15.48-3.11.18-.51-.4-.92-.85-.62a9.92 9.92 0 0 0-.32-1.1z',
  logout:
    'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
}

const NAV = [
  { to: '/', label: 'داشبورد', icon: 'dashboard', end: true, roles: null },
  { to: '/current-actions', label: 'اقدام‌های جاری', icon: 'currentActions', roles: IT_ROLES },
  { to: '/requests', label: 'درخواست‌های خدمت', icon: 'requests', roles: null },
  { to: '/tasks', label: 'وظایف', icon: 'tasks', roles: STAFF },
  { to: '/work-logs', label: 'گزارش کارکرد', icon: 'worklogs', roles: STAFF },
  { to: '/reports', label: 'گزارش‌های مدیریتی', icon: 'reports', roles: REPORT_ROLES },
  { to: '/org-units', label: 'واحدهای سازمانی', icon: 'orgUnits', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/positions', label: 'جایگاه/مشاغل', icon: 'positions', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/skills', label: 'مهارت‌ها', icon: 'skills', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/teams', label: 'تیم‌ها', icon: 'teams', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/service-catalog', label: 'کاتالوگ خدمات', icon: 'catalog', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/users', label: 'کاربران', icon: 'users', roles: ['SystemAdministrator', 'ITManager'] },
  { to: '/roles', label: 'نقش‌ها و دسترسی', icon: 'roles', roles: ['SystemAdministrator'] },
]

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export default function AppLayout() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  const roles = useSelector(selectRoles)
  const [theme, setTheme] = useState(getInitialTheme)
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const canSee = (item) => !item.roles || roles.some((role) => item.roles.includes(role))

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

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
          <div className="topbar-roles">
            {roles.map((role) => (
              <span className="role-pill" key={role}>
                {ROLE_LABELS[role] ?? role}
              </span>
            ))}
            {roles.length === 0 ? <span className="small muted">کاربر سامانه</span> : null}
          </div>

          <div className="row">
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'فعال‌سازی تم روشن' : 'فعال‌سازی تم دارک'}
              title={theme === 'dark' ? 'تم روشن' : 'تم دارک'}
            >
              <Icon path={theme === 'dark' ? ICONS.sun : ICONS.moon} />
              <span>{theme === 'dark' ? 'تم روشن' : 'تم دارک'}</span>
            </button>

            <button
              type="button"
              className="topbar-user topbar-user-btn"
              onClick={() => setProfileOpen(true)}
              title="مشاهده پروفایل و تغییر رمز عبور"
              aria-label="مشاهده پروفایل و تغییر رمز عبور"
            >
              <span className="avatar" aria-hidden="true">
                {user?.fullName?.charAt(0) ?? '؟'}
              </span>
              <span>{user?.fullName}</span>
            </button>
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

      {profileOpen ? <ProfileModal onClose={() => setProfileOpen(false)} /> : null}
    </div>
  )
}