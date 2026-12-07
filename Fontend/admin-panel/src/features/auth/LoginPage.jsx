import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useLoginMutation } from '../../app/api'
import { selectIsAuthenticated, setCredentials } from './authSlice'

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const isAuthenticated = useSelector(selectIsAuthenticated)

  const [userName, setUserName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [login, { isLoading }] = useLoginMutation()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    try {
      const result = await login({ userName, password }).unwrap()
      dispatch(
        setCredentials({
          accessToken: result.accessToken,
          user: {
            id: result.userId,
            userName: result.userName,
            fullName: result.fullName,
            roles: result.roles,
          },
        }),
      )
      navigate(location.state?.from ?? '/', { replace: true })
    } catch (err) {
      setError(err?.data?.detail ?? 'نام کاربری یا رمز عبور نادرست است.')
    }
  }

  return (
    <div className="login-wrap">
      <section className="login-side">
        <h1>سامانه مدیریت درخواست‌ها، وظایف و عملکرد اداره فناوری اطلاعات</h1>
        <p className="muted">
          ثبت و پیگیری درخواست‌های خدمت واحدهای سازمانی، ارجاع به گروه‌های تخصصی، تعریف وظایف و ثبت نفرساعت.
        </p>
        <ul>
          <li>کارتابل رئیس اداره برای بررسی و ارجاع درخواست‌ها</li>
          <li>تخصیص وظیفه به چند کارشناس با نفرساعت تخمینی</li>
          <li>ثبت و تأیید گزارش کارکرد و محاسبه پیشرفت واقعی</li>
          <li>داشبورد و گزارش‌های مدیریتی</li>
        </ul>
      </section>

      <section className="login-form">
        <form className="login-card" onSubmit={submit}>
          <h2 style={{ marginBottom: 4 }}>ورود به سامانه</h2>
          <p className="small muted" style={{ marginBottom: 18 }}>
            با حساب سازمانی خود وارد شوید.
          </p>

          {error ? <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div> : null}

          <div className="field">
            <label htmlFor="userName">نام کاربری</label>
            <input
              id="userName"
              value={userName}
              onChange={(event) => setUserName(event.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">رمز عبور</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn" style={{ width: '100%' }} disabled={isLoading}>
            {isLoading ? 'در حال ورود…' : 'ورود'}
          </button>

          <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
            حساب کاربری ندارید؟ <Link to="/register">ثبت‌نام</Link>
          </p>

          {import.meta.env.DEV ? (
            <div className="demo-hint">
              حساب‌های نمونه (فقط محیط توسعه):
              <br />
              admin / it.manager / expert.hardware / requester.hr
              <br />
              رمز همه: ChangeMe@12345
            </div>
          ) : null}
        </form>
      </section>
    </div>
  )
}
