import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useGetCaptchaQuery, useLoginMutation } from '../../app/api'
import { selectIsAuthenticated, setCredentials } from './authSlice'

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const isAuthenticated = useSelector(selectIsAuthenticated)

  const [userName, setUserName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [captchaError, setCaptchaError] = useState('')
  const [login, { isLoading }] = useLoginMutation()
  const {
    data: captchaData,
    isLoading: captchaLoading,
    isFetching: captchaFetching,
    refetch: refetchCaptcha,
  } = useGetCaptchaQuery(undefined, { refetchOnMountOrArgChange: true })

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setCaptchaError('')

    if (!captchaData?.captchaId || !captchaCode) {
      setCaptchaError('لطفاً کد امنیتی CAPTCHA را وارد کنید.')
      return
    }

    try {
      const result = await login({
        userName,
        password,
        captchaId: captchaData.captchaId,
        captchaCode,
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
      navigate(location.state?.from ?? '/', { replace: true })
    } catch (err) {
      setError(err?.data?.detail ?? 'نام کاربری یا رمز عبور نادرست است.')
      setCaptchaCode('')
      refetchCaptcha()
    }
  }

  const features = [
    {
      title: 'کارتابل هوشمند مدیریت',
      desc: 'بررسی سریع و ارجاع هدفمند درخواست‌های واحدهای سازمانی',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
          />
        </svg>
      ),
    },
    {
      title: 'تخصیص تیمی و نفرساعت',
      desc: 'تعریف وظایف برای چند کارشناس با برآورد دقیق زمان اجرا',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      ),
    },
    {
      title: 'پایش عملکرد و گزارش کارکرد',
      desc: 'ثبت و تأیید گزارش‌ها همراه با محاسبه خودکار پیشرفت واقعی',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      ),
    },
  ]

  const isCaptchaBusy = captchaLoading || captchaFetching

  return (
    <div className="md3-login-page" dir="rtl">
      <style>{`
        .md3-login-page {
          --md-primary: #4f46e5;
          --md-primary-dark: #3730a3;
          --md-secondary: #06b6d4;
          --md-accent: #8b5cf6;
          --md-surface: #ffffff;
          --md-bg: #f1f5f9;
          --md-text-main: #0f172a;
          --md-text-muted: #64748b;
          --md-border: #cbd5e1;
          --md-error-bg: #fef2f2;
          --md-error-text: #dc2626;
          --md-error-border: #fecaca;

          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 10% 20%, rgba(79, 70, 229, 0.08) 0%, transparent 45%),
                      radial-gradient(circle at 90% 80%, rgba(6, 182, 212, 0.1) 0%, transparent 45%),
                      var(--md-bg);
          padding: 24px;
          font-family: inherit;
          box-sizing: border-box;
        }

        .md3-login-container {
          width: 100%;
          max-width: 1120px;
          min-height: 620px;
          display: grid;
          grid-template-columns: 1.15fr 0.85fr;
          background: var(--md-surface);
          border-radius: 28px;
          overflow: hidden;
          box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.14),
                      0 0 1px 1px rgba(15, 23, 42, 0.04);
          animation: md3FadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes md3FadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .md3-hero-panel {
          position: relative;
          padding: 48px 44px;
          background: linear-gradient(135deg, #312e81 0%, #4f46e5 48%, #0284c7 100%);
          color: #ffffff;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
        }

        .md3-blob {
          position: absolute;
          border-radius: 50%;
          filter: blur(45px);
          opacity: 0.55;
          pointer-events: none;
          animation: md3Float 10s ease-in-out infinite alternate;
        }

        .md3-blob-1 {
          width: 280px;
          height: 280px;
          background: #22d3ee;
          top: -70px;
          left: -60px;
        }

        .md3-blob-2 {
          width: 320px;
          height: 320px;
          background: #a855f7;
          bottom: -90px;
          right: -70px;
          animation-delay: -5s;
        }

        @keyframes md3Float {
          0% { transform: translate(0, 0) scale(1); }
          100% { transform: translate(20px, -20px) scale(1.08); }
        }

        .md3-hero-content {
          position: relative;
          z-index: 2;
        }

        .md3-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.24);
          padding: 6px 14px;
          border-radius: 999px;
          font-size: 0.82rem;
          font-weight: 500;
          margin-bottom: 24px;
          letter-spacing: 0.2px;
        }

        .md3-badge-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow: 0 0 10px #38bdf8;
        }

        .md3-hero-title {
          font-size: 1.75rem;
          font-weight: 800;
          line-height: 1.45;
          margin: 0 0 14px 0;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
        }

        .md3-hero-subtitle {
          font-size: 0.95rem;
          line-height: 1.75;
          color: rgba(255, 255, 255, 0.86);
          margin: 0 0 32px 0;
        }

        .md3-feature-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
          position: relative;
          z-index: 2;
        }

        .md3-feature-card {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          padding: 14px 16px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.16);
          transition: transform 0.25s ease, background 0.25s ease;
        }

        .md3-feature-card:hover {
          transform: translateX(-4px);
          background: rgba(255, 255, 255, 0.16);
        }

        .md3-feature-icon {
          width: 38px;
          height: 38px;
          min-width: 38px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.18);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
        }

        .md3-feature-icon svg {
          width: 20px;
          height: 20px;
        }

        .md3-feature-text h4 {
          margin: 0 0 3px 0;
          font-size: 0.94rem;
          font-weight: 700;
          color: #ffffff;
        }

        .md3-feature-text p {
          margin: 0;
          font-size: 0.82rem;
          color: rgba(255, 255, 255, 0.8);
          line-height: 1.5;
        }

        .md3-form-panel {
          padding: 44px 42px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          background: var(--md-surface);
        }

        .md3-form-header {
          margin-bottom: 24px;
        }

        .md3-logo-box {
          width: 52px;
          height: 52px;
          border-radius: 16px;
          background: linear-gradient(135deg, var(--md-primary), var(--md-secondary));
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          margin-bottom: 16px;
          box-shadow: 0 10px 20px -5px rgba(79, 70, 229, 0.35);
        }

        .md3-logo-box svg {
          width: 26px;
          height: 26px;
        }

        .md3-form-title {
          font-size: 1.55rem;
          font-weight: 800;
          color: var(--md-text-main);
          margin: 0 0 6px 0;
        }

        .md3-form-desc {
          font-size: 0.9rem;
          color: var(--md-text-muted);
          margin: 0;
        }

        .md3-alert-error {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 14px;
          border-radius: 14px;
          background: var(--md-error-bg);
          border: 1px solid var(--md-error-border);
          color: var(--md-error-text);
          font-size: 0.86rem;
          font-weight: 500;
          margin-bottom: 18px;
          animation: md3Shake 0.35s ease;
        }

        @keyframes md3Shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }

        .md3-field {
          position: relative;
          margin-bottom: 18px;
        }

        .md3-input-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .md3-input-icon {
          position: absolute;
          right: 14px;
          width: 20px;
          height: 20px;
          color: var(--md-text-muted);
          pointer-events: none;
          transition: color 0.2s ease;
        }

        .md3-input {
          width: 100%;
          height: 54px;
          padding: 14px 44px 14px 44px;
          font-size: 0.95rem;
          font-family: inherit;
          color: var(--md-text-main);
          background: #f8fafc;
          border: 1.5px solid var(--md-border);
          border-radius: 14px;
          outline: none;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          box-sizing: border-box;
        }

        .md3-input:hover {
          border-color: #94a3b8;
          background: #ffffff;
        }

        .md3-input:focus {
          border-color: var(--md-primary);
          background: #ffffff;
          box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.12);
        }

        .md3-input:focus ~ .md3-input-icon {
          color: var(--md-primary);
        }

        .md3-label {
          position: absolute;
          right: 42px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 0.92rem;
          color: var(--md-text-muted);
          pointer-events: none;
          padding: 0 6px;
          background: transparent;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .md3-input:focus ~ .md3-label,
        .md3-input:not(:placeholder-shown) ~ .md3-label {
          top: 0;
          right: 14px;
          font-size: 0.78rem;
          font-weight: 600;
          color: var(--md-primary);
          background: var(--md-surface);
          border-radius: 6px;
        }

        .md3-input:not(:focus):not(:placeholder-shown) ~ .md3-label {
          color: var(--md-text-muted);
        }

        .md3-toggle-pass {
          position: absolute;
          left: 12px;
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 6px;
          border-radius: 8px;
          color: var(--md-text-muted);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s, color 0.2s;
        }

        .md3-toggle-pass:hover {
          background: #f1f5f9;
          color: var(--md-primary);
        }

        /* استایل متریال و یکپارچه برای کپچا */
        .md3-captcha-box {
          background: #f8fafc;
          border: 1.5px solid #e2e8f0;
          border-radius: 18px;
          padding: 14px;
          margin-bottom: 18px;
          transition: border-color 0.2s ease, background 0.2s ease;
        }

        .md3-captcha-box:focus-within {
          border-color: rgba(79, 70, 229, 0.45);
          background: #ffffff;
          box-shadow: 0 6px 18px -8px rgba(79, 70, 229, 0.18);
        }

        .md3-captcha-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 10px;
        }

        .md3-captcha-hint {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 600;
          color: #334155;
          line-height: 1.4;
        }

        .md3-captcha-hint svg {
          width: 16px;
          height: 16px;
          min-width: 16px;
          color: var(--md-primary);
        }

        .md3-captcha-visual-row {
          display: grid;
          grid-template-columns: 1fr 124px;
          align-items: center;
          gap: 10px;
        }

        .md3-captcha-image-wrap {
          position: relative;
          height: 50px;
          border-radius: 12px;
          background: #ffffff;
          border: 1px solid #cbd5e1;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .md3-captcha-image {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          user-select: none;
        }

        .md3-captcha-skeleton {
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
          background-size: 200% 100%;
          animation: md3Shimmer 1.3s infinite;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.78rem;
          color: var(--md-text-muted);
        }

        @keyframes md3Shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        .md3-captcha-refresh {
          height: 36px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid #cbd5e1;
          background: #ffffff;
          color: #334155;
          font-family: inherit;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s ease;
          white-space: nowrap;
        }

        .md3-captcha-refresh:hover:not(:disabled) {
          border-color: var(--md-primary);
          color: var(--md-primary);
          background: rgba(79, 70, 229, 0.05);
        }

        .md3-captcha-refresh:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .md3-captcha-refresh.is-spinning svg {
          animation: md3Spin 0.7s linear infinite;
        }

        .md3-captcha-input {
          width: 100%;
          height: 50px;
          padding: 0 12px;
          font-size: 1.05rem;
          font-weight: 700;
          font-family: inherit;
          color: var(--md-text-main);
          background: #ffffff;
          border: 1.5px solid var(--md-border);
          border-radius: 12px;
          outline: none;
          text-align: center;
          letter-spacing: 3px;
          transition: all 0.2s ease;
          box-sizing: border-box;
        }

        .md3-captcha-input:hover {
          border-color: #94a3b8;
        }

        .md3-captcha-input:focus {
          border-color: var(--md-primary);
          box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.14);
        }

        .md3-captcha-input.has-error {
          border-color: var(--md-error-text);
          box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12);
        }

        .md3-helper-error {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          font-size: 0.78rem;
          font-weight: 600;
          color: var(--md-error-text);
        }

        .md3-submit-btn {
          width: 100%;
          height: 52px;
          margin-top: 6px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, var(--md-primary) 0%, #6366f1 50%, #0ea5e9 100%);
          background-size: 200% auto;
          color: #ffffff;
          font-family: inherit;
          font-size: 1rem;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          box-shadow: 0 10px 22px -6px rgba(79, 70, 229, 0.45);
          transition: all 0.3s ease;
        }

        .md3-submit-btn:hover:not(:disabled) {
          background-position: right center;
          transform: translateY(-2px);
          box-shadow: 0 14px 26px -6px rgba(79, 70, 229, 0.55);
        }

        .md3-submit-btn:active:not(:disabled) {
          transform: translateY(0);
        }

        .md3-submit-btn:disabled {
          opacity: 0.72;
          cursor: not-allowed;
        }

        .md3-spinner {
          width: 20px;
          height: 20px;
          border: 2.5px solid rgba(255, 255, 255, 0.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: md3Spin 0.75s linear infinite;
        }

        @keyframes md3Spin {
          to { transform: rotate(360deg); }
        }

        .md3-register-link {
          margin-top: 22px;
          text-align: center;
          font-size: 0.9rem;
          color: var(--md-text-muted);
        }

        .md3-register-link a {
          color: var(--md-primary);
          font-weight: 700;
          text-decoration: none;
          padding: 4px 8px;
          border-radius: 8px;
          transition: background 0.2s;
        }

        .md3-register-link a:hover {
          background: rgba(79, 70, 229, 0.08);
        }

        @media (max-width: 900px) {
          .md3-login-container {
            grid-template-columns: 1fr;
            max-width: 480px;
            min-height: auto;
          }

          .md3-hero-panel {
            padding: 32px 28px;
          }

          .md3-hero-title {
            font-size: 1.35rem;
          }

          .md3-feature-list {
            display: none;
          }

          .md3-hero-subtitle {
            margin-bottom: 0;
          }

          .md3-form-panel {
            padding: 36px 28px;
          }
        }

        @media (max-width: 440px) {
          .md3-captcha-visual-row {
            grid-template-columns: 1fr;
          }

          .md3-captcha-input {
            height: 46px;
          }
        }
      `}</style>

      <div className="md3-login-container">
        {/* پنل معرفی و ویژگی‌ها */}
        <section className="md3-hero-panel">
          <div className="md3-blob md3-blob-1" />
          <div className="md3-blob md3-blob-2" />

          <div className="md3-hero-content">
            <div className="md3-badge">
              <span className="md3-badge-dot" />
              <span>پورتال یکپارچه فناوری اطلاعات</span>
            </div>

            <h1 className="md3-hero-title">
              سامانه مدیریت درخواست‌ها، وظایف و عملکرد اداره فناوری اطلاعات
            </h1>
            <p className="md3-hero-subtitle">
              بستر متمرکز ثبت و پیگیری درخواست‌های خدمت واحدهای سازمانی، ارجاع هوشمند به گروه‌های تخصصی و پایش دقیق نفرساعت.
            </p>
          </div>

          <div className="md3-feature-list">
            {features.map((item, idx) => (
              <div className="md3-feature-card" key={idx}>
                <div className="md3-feature-icon">{item.icon}</div>
                <div className="md3-feature-text">
                  <h4>{item.title}</h4>
                  <p>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* پنل فرم ورود */}
        <section className="md3-form-panel">
          <form onSubmit={submit}>
            <div className="md3-form-header">
              <div className="md3-logo-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              </div>
              <h2 className="md3-form-title">ورود به سامانه</h2>
              <p className="md3-form-desc">برای دسترسی به کارتابل سازمانی وارد شوید</p>
            </div>

            {error ? (
              <div className="md3-alert-error" role="alert">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            ) : null}

            <div className="md3-field">
              <div className="md3-input-wrapper">
                <input
                  id="userName"
                  className="md3-input"
                  placeholder=" "
                  value={userName}
                  onChange={(event) => setUserName(event.target.value)}
                  autoComplete="username"
                  required
                />
                <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
                <label htmlFor="userName" className="md3-label">
                  نام کاربری
                </label>
              </div>
            </div>

            <div className="md3-field">
              <div className="md3-input-wrapper">
                <input
                  id="password"
                  className="md3-input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder=" "
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                  />
                </svg>
                <label htmlFor="password" className="md3-label">
                  رمز عبور
                </label>
                <button
                  type="button"
                  className="md3-toggle-pass"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                >
                  {showPassword ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* باکس متریال کپچا */}
            <div className="md3-captcha-box">
              <div className="md3-captcha-top">
                <label htmlFor="captchaCode" className="md3-captcha-hint">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span>جمع عدد دو رقمی و یک رقمی را وارد کنید</span>
                </label>

                <button
                  type="button"
                  className={`md3-captcha-refresh ${isCaptchaBusy ? 'is-spinning' : ''}`}
                  disabled={isCaptchaBusy}
                  onClick={() => {
                    setCaptchaCode('')
                    setCaptchaError('')
                    refetchCaptcha()
                  }}
                  aria-label="تجدید کد امنیتی"
                  title="تجدید کد امنیتی"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  <span>کد جدید</span>
                </button>
              </div>

              <div className="md3-captcha-visual-row">
                <div className="md3-captcha-image-wrap">
                  {captchaLoading || !captchaData?.imageDataUrl ? (
                    <div className="md3-captcha-skeleton" role="status">
                      در حال بارگذاری تصویر…
                    </div>
                  ) : (
                    <img
                      className="md3-captcha-image"
                      src={captchaData.imageDataUrl}
                      alt="کد امنیتی CAPTCHA"
                      onError={() => setCaptchaError('نمایش تصویر کد امنیتی با خطا مواجه شد.')}
                      loading="eager"
                      referrerPolicy="no-referrer"
                    />
                  )}
                </div>

                <input
                  id="captchaCode"
                  className={`md3-captcha-input ${captchaError ? 'has-error' : ''}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={captchaCode}
                  onChange={(e) => {
                    setCaptchaCode(e.target.value.replace(/\D/g, ''))
                    setCaptchaError('')
                  }}
                  placeholder="پاسخ"
                  aria-label="حاصل جمع کد امنیتی"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  disabled={captchaLoading}
                  required
                />
              </div>

              {captchaError ? (
                <div className="md3-helper-error" role="alert">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>{captchaError}</span>
                </div>
              ) : null}
            </div>

            <button
              type="submit"
              className="md3-submit-btn"
              disabled={isLoading || captchaLoading || !captchaData?.captchaId || !captchaCode}
            >
              {isLoading ? (
                <>
                  <span className="md3-spinner" />
                  <span>در حال احراز هویت…</span>
                </>
              ) : (
                <>
                  <span>ورود به حساب کاربری</span>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"
                    />
                  </svg>
                </>
              )}
            </button>

            <p className="md3-register-link">
              حساب کاربری ندارید؟ <Link to="/register">ایجاد حساب جدید</Link>
            </p>
          </form>
        </section>
      </div>
    </div>
  )
}