import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useRegisterMutation } from '../../app/api'
import { selectIsAuthenticated, setCredentials } from './authSlice'

export default function RegisterPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const isAuthenticated = useSelector(selectIsAuthenticated)

  const [fullName, setFullName] = useState('')
  const [userName, setUserName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [register, { isLoading }] = useRegisterMutation()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const passwordsMatch = password === confirmPassword
  const invalid =
    !fullName.trim() ||
    !userName.trim() ||
    password.length < 8 ||
    !passwordsMatch

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!passwordsMatch) {
      setError('تکرار رمز عبور با رمز عبور یکسان نیست.')
      return
    }
    try {
      const result = await register({
        fullName: fullName.trim(),
        userName: userName.trim(),
        email: email.trim() || null,
        password,
      }).unwrap()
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
      navigate('/', { replace: true })
    } catch (err) {
      setError(err?.data?.detail ?? 'ایجاد حساب کاربری انجام نشد.')
    }
  }

  return (
    <div className="login-wrap">
      <section className="login-side">
        <h1>ایجاد حساب کاربری</h1>
        <p className="muted">
          با ثبت‌نام، حساب شما با نقش «درخواست‌دهنده» ساخته می‌شود؛ از این حساب می‌توانید درخواست خدمت
          ثبت و پیگیری کنید.
        </p>
        <ul>
          <li>دسترسی‌های تخصصی (کارشناس، سرپرست، رئیس اداره) توسط مدیر سامانه اعطا می‌شود</li>
          <li>نام کاربری و رمز عبور را در جای امن نگه دارید</li>
          <li>برای بازیابی رمز عبور با مدیر سامانه تماس بگیرید</li>
        </ul>
      </section>

      <section className="login-form">
        <form className="login-card" onSubmit={submit}>
          <h2 style={{ marginBottom: 4 }}>ثبت‌نام</h2>
          <p className="small muted" style={{ marginBottom: 18 }}>
            اطلاعات حساب خود را وارد کنید.
          </p>

          {error ? <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div> : null}

          <div className="field">
            <label htmlFor="fullName">نام و نام خانوادگی</label>
            <input
              id="fullName"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              required
            />
          </div>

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
            <label htmlFor="email">نشانی ایمیل (اختیاری)</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label htmlFor="password">رمز عبور</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <span className="small muted">
              حداقل ۸ کاراکتر، شامل حرف بزرگ، حرف کوچک و رقم.
            </span>
          </div>

          <div className="field">
            <label htmlFor="confirmPassword">تکرار رمز عبور</label>
            <input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <button type="submit" className="btn" style={{ width: '100%' }} disabled={isLoading || invalid}>
            {isLoading ? 'در حال ثبت‌نام…' : 'ایجاد حساب'}
          </button>

          <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
            حساب دارید؟ <Link to="/login">ورود به سامانه</Link>
          </p>
        </form>
      </section>
    </div>
  )
}
