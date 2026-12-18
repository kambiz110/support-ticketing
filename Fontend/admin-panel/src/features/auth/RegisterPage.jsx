import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useGetCaptchaQuery, useGetPublicOrganizationalUnitsQuery, useRegisterMutation } from '../../app/api'
import { selectIsAuthenticated, setCredentials } from './authSlice'

export default function RegisterPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const isAuthenticated = useSelector(selectIsAuthenticated)

  const [fullName, setFullName] = useState('')
  const [personnelNumber, setPersonnelNumber] = useState('')
  const [rank, setRank] = useState('')
  const [unitId, setUnitId] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [captchaError, setCaptchaError] = useState('')
  const {
    data: captchaData,
    isLoading: captchaLoading,
    isFetching: captchaFetching,
    refetch: refetchCaptcha,
  } = useGetCaptchaQuery(undefined, { refetchOnMountOrArgChange: true })

  const [register, { isLoading }] = useRegisterMutation()
  const unitsQuery = useGetPublicOrganizationalUnitsQuery()

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  const handlePersonnelNumberChange = (event) => {
    setPersonnelNumber(event.target.value)
  }

  // بررسی معیارهای امنیتی رمز عبور
  const hasMinLen = password.length >= 8
  const hasUpper = /[A-Z]/.test(password)
  const hasLower = /[a-z]/.test(password)
  const hasNumber = /\d/.test(password)
  const passwordsMatch = password === confirmPassword

  const invalid =
    !fullName.trim() ||
    !personnelNumber.trim() ||
    !rank.trim() ||
    !unitId ||
    password.length < 8 ||
    !passwordsMatch

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setCaptchaError('')

    if (!passwordsMatch) {
      setError('تکرار رمز عبور با رمز عبور یکسان نیست.')
      return
    }

    if (!captchaData?.captchaId || !captchaCode) {
      setCaptchaError('لطفاً کد امنیتی CAPTCHA را وارد کنید.')
      return
    }

    try {
      const result = await register({
        fullName: fullName.trim(),
        // در بک‌اند و دیتابیس نام کاربری همان شماره پرسنلی ذخیره می‌شود.
        userName: personnelNumber.trim(),
        personnelNumber: personnelNumber.trim(),
        rank: rank.trim(),
        organizationalUnitId: unitId,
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
      navigate('/', { replace: true })
    } catch (err) {
      setError(err?.data?.detail ?? 'ایجاد حساب کاربری انجام نشد.')
      setCaptchaCode('')
      refetchCaptcha()
    }
  }

  const guidelines = [
    {
      title: 'نقش پیش‌فرض درخواست‌دهنده',
      desc: 'پس از ثبت‌نام می‌توانید بلافاصله درخواست‌های خدمت ثبت و پیگیری کنید؛ سطوح کارشناس و مدیریت توسط مدیر سامانه اعطا می‌شود.',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
          />
        </svg>
      ),
    },
    {
      title: 'حفاظت از اطلاعات ورود',
      desc: 'شماره پرسنلی و رمز عبور خود را در جای امن نگهداری کنید و از رمزهای تکراری استفاده نکنید.',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      ),
    },
    {
      title: 'پشتیبانی و بازیابی دسترسی',
      desc: 'در صورت فراموشی رمز عبور یا نیاز به تغییر واحد سازمانی، با راهبر سامانه فناوری اطلاعات تماس بگیرید.',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z"
          />
        </svg>
      ),
    },
  ]

  const isCaptchaBusy = captchaLoading || captchaFetching

  return (
    <div className="md3-reg-page" dir="rtl">
      <style>{`
        .md3-reg-page {
          --md-primary: #4f46e5;
          --md-primary-dark: #3730a3;
          --md-secondary: #06b6d4;
          --md-accent: #8b5cf6;
          --md-surface: #ffffff;
          --md-bg: #f1f5f9;
          --md-text-main: #0f172a;
          --md-text-muted: #64748b;
          --md-border: #cbd5e1;
          --md-success: #10b981;
          --md-error-bg: #fef2f2;
          --md-error-text: #dc2626;
          --md-error-border: #fecaca;

          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 12% 18%, rgba(79, 70, 229, 0.08) 0%, transparent 45%),
                      radial-gradient(circle at 88% 82%, rgba(6, 182, 212, 0.1) 0%, transparent 45%),
                      var(--md-bg);
          padding: 24px;
          font-family: inherit;
          box-sizing: border-box;
        }

        .md3-reg-container {
          width: 100%;
          max-width: 1220px;
          display: grid;
          grid-template-columns: 0.88fr 1.12fr;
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

        .md3-reg-hero {
          position: relative;
          padding: 44px 38px;
          background: linear-gradient(145deg, #312e81 0%, #4f46e5 50%, #0284c7 100%);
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
          opacity: 0.52;
          pointer-events: none;
          animation: md3Float 10s ease-in-out infinite alternate;
        }

        .md3-blob-1 {
          width: 260px;
          height: 260px;
          background: #22d3ee;
          top: -60px;
          left: -50px;
        }

        .md3-blob-2 {
          width: 300px;
          height: 300px;
          background: #a855f7;
          bottom: -80px;
          right: -60px;
          animation-delay: -5s;
        }

        @keyframes md3Float {
          0% { transform: translate(0, 0) scale(1); }
          100% { transform: translate(18px, -18px) scale(1.07); }
        }

        .md3-hero-top {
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
          font-size: 0.8rem;
          font-weight: 500;
          margin-bottom: 22px;
        }

        .md3-badge-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow: 0 0 10px #38bdf8;
        }

        .md3-hero-title {
          font-size: 1.65rem;
          font-weight: 800;
          line-height: 1.4;
          margin: 0 0 12px 0;
        }

        .md3-hero-subtitle {
          font-size: 0.92rem;
          line-height: 1.75;
          color: rgba(255, 255, 255, 0.86);
          margin: 0 0 28px 0;
        }

        .md3-guide-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
          position: relative;
          z-index: 2;
        }

        .md3-guide-card {
          display: flex;
          align-items: flex-start;
          gap: 13px;
          padding: 14px 15px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.16);
          transition: transform 0.25s ease, background 0.25s ease;
        }

        .md3-guide-card:hover {
          transform: translateX(-4px);
          background: rgba(255, 255, 255, 0.16);
        }

        .md3-guide-icon {
          width: 36px;
          height: 36px;
          min-width: 36px;
          border-radius: 11px;
          background: rgba(255, 255, 255, 0.18);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
        }

        .md3-guide-icon svg {
          width: 19px;
          height: 19px;
        }

        .md3-guide-text h4 {
          margin: 0 0 4px 0;
          font-size: 0.91rem;
          font-weight: 700;
          color: #ffffff;
        }

        .md3-guide-text p {
          margin: 0;
          font-size: 0.8rem;
          color: rgba(255, 255, 255, 0.82);
          line-height: 1.55;
        }

        .md3-reg-form-panel {
          padding: 40px 44px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          background: var(--md-surface);
        }

        .md3-form-header {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 22px;
        }

        .md3-logo-box {
          width: 48px;
          height: 48px;
          min-width: 48px;
          border-radius: 15px;
          background: linear-gradient(135deg, var(--md-primary), var(--md-secondary));
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          box-shadow: 0 10px 20px -5px rgba(79, 70, 229, 0.35);
        }

        .md3-logo-box svg {
          width: 24px;
          height: 24px;
        }

        .md3-form-title {
          font-size: 1.45rem;
          font-weight: 800;
          color: var(--md-text-main);
          margin: 0 0 4px 0;
        }

        .md3-form-desc {
          font-size: 0.88rem;
          color: var(--md-text-muted);
          margin: 0;
        }

        .md3-alert-error {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 14px;
          border-radius: 14px;
          background: var(--md-error-bg);
          border: 1px solid var(--md-error-border);
          color: var(--md-error-text);
          font-size: 0.85rem;
          font-weight: 500;
          margin-bottom: 18px;
          animation: md3Shake 0.35s ease;
        }

        @keyframes md3Shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }

        .md3-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
          align-items: start;
        }

        .md3-col-span-2 {
          grid-column: span 2;
        }

        .md3-section-divider {
          grid-column: span 2;
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--md-primary);
          margin: 2px 0;
        }

        .md3-section-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: linear-gradient(to left, rgba(79, 70, 229, 0.25), transparent);
        }

        .md3-field {
          position: relative;
        }

        .md3-input-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .md3-input-icon {
          position: absolute;
          right: 13px;
          width: 19px;
          height: 19px;
          color: var(--md-text-muted);
          pointer-events: none;
          transition: color 0.2s ease;
        }

        .md3-input,
        .md3-select {
          width: 100%;
          height: 50px;
          padding: 12px 40px 12px 14px;
          font-size: 0.91rem;
          font-family: inherit;
          color: var(--md-text-main);
          background: #f8fafc;
          border: 1.5px solid var(--md-border);
          border-radius: 13px;
          outline: none;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          box-sizing: border-box;
        }

        .md3-input-pass {
          padding-left: 42px;
        }

        .md3-select {
          appearance: none;
          cursor: pointer;
          padding-left: 36px;
        }

        .md3-select-arrow {
          position: absolute;
          left: 13px;
          width: 18px;
          height: 18px;
          color: var(--md-text-muted);
          pointer-events: none;
        }

        .md3-input:hover,
        .md3-select:hover {
          border-color: #94a3b8;
          background: #ffffff;
        }

        .md3-input:focus,
        .md3-select:focus {
          border-color: var(--md-primary);
          background: #ffffff;
          box-shadow: 0 0 0 3.5px rgba(79, 70, 229, 0.12);
        }

        .md3-input:focus ~ .md3-input-icon,
        .md3-select:focus ~ .md3-input-icon {
          color: var(--md-primary);
        }

        .md3-label {
          position: absolute;
          right: 38px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 0.88rem;
          color: var(--md-text-muted);
          pointer-events: none;
          padding: 0 5px;
          background: transparent;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          white-space: nowrap;
        }

        .md3-input:focus ~ .md3-label,
        .md3-input:not(:placeholder-shown) ~ .md3-label,
        .md3-select:focus ~ .md3-label,
        .md3-select:valid ~ .md3-label {
          top: 0;
          right: 12px;
          font-size: 0.74rem;
          font-weight: 600;
          color: var(--md-primary);
          background: var(--md-surface);
          border-radius: 5px;
        }

        .md3-input:not(:focus):not(:placeholder-shown) ~ .md3-label,
        .md3-select:not(:focus):valid ~ .md3-label {
          color: var(--md-text-muted);
        }

        .md3-toggle-pass {
          position: absolute;
          left: 10px;
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 5px;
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

        .md3-helper-error {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 6px;
          font-size: 0.76rem;
          font-weight: 600;
          color: var(--md-error-text);
        }

        .md3-pass-rules {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 8px;
        }

        .md3-rule-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 0.73rem;
          font-weight: 500;
          background: #f1f5f9;
          color: var(--md-text-muted);
          border: 1px solid #e2e8f0;
          transition: all 0.2s ease;
        }

        .md3-rule-pill.valid {
          background: #ecfdf5;
          color: #047857;
          border-color: #a7f3d0;
        }

        .md3-match-badge {
          margin-top: 8px;
          font-size: 0.76rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 5px;
        }

        /* باکس متریال و یکپارچه برای کپچا */
        .md3-captcha-box {
          background: #f8fafc;
          border: 1.5px solid #e2e8f0;
          border-radius: 18px;
          padding: 14px;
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
          grid-template-columns: 1fr 136px;
          align-items: center;
          gap: 10px;
        }

        .md3-captcha-image-wrap {
          position: relative;
          height: 48px;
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
          height: 35px;
          padding: 0 11px;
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
          height: 48px;
          padding: 0 12px;
          font-size: 1.02rem;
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

        .md3-submit-btn {
          width: 100%;
          height: 50px;
          margin-top: 2px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(135deg, var(--md-primary) 0%, #6366f1 50%, #0ea5e9 100%);
          background-size: 200% auto;
          color: #ffffff;
          font-family: inherit;
          font-size: 0.98rem;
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

        .md3-submit-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
          box-shadow: none;
        }

        .md3-spinner {
          width: 19px;
          height: 19px;
          border: 2.5px solid rgba(255, 255, 255, 0.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: md3Spin 0.75s linear infinite;
        }

        @keyframes md3Spin {
          to { transform: rotate(360deg); }
        }

        .md3-login-link {
          margin-top: 18px;
          text-align: center;
          font-size: 0.88rem;
          color: var(--md-text-muted);
        }

        .md3-login-link a {
          color: var(--md-primary);
          font-weight: 700;
          text-decoration: none;
          padding: 4px 8px;
          border-radius: 8px;
          transition: background 0.2s;
        }

        .md3-login-link a:hover {
          background: rgba(79, 70, 229, 0.08);
        }

        @media (max-width: 980px) {
          .md3-reg-container {
            grid-template-columns: 1fr;
            max-width: 620px;
          }

          .md3-reg-hero {
            padding: 30px 28px;
          }

          .md3-guide-list {
            display: none;
          }

          .md3-hero-subtitle {
            margin-bottom: 0;
          }

          .md3-reg-form-panel {
            padding: 32px 26px;
          }
        }

        @media (max-width: 580px) {
          .md3-grid {
            grid-template-columns: 1fr;
          }

          .md3-col-span-2,
          .md3-section-divider {
            grid-column: span 1;
          }

          .md3-captcha-visual-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="md3-reg-container">
        {/* پنل راهنما و معرفی */}
        <section className="md3-reg-hero">
          <div className="md3-blob md3-blob-1" />
          <div className="md3-blob md3-blob-2" />

          <div className="md3-hero-top">
            <div className="md3-badge">
              <span className="md3-badge-dot" />
              <span>عضویت در پورتال فناوری اطلاعات</span>
            </div>

            <h1 className="md3-hero-title">ایجاد حساب کاربری جدید</h1>
            <p className="md3-hero-subtitle">
              با تکمیل اطلاعات سازمانی، حساب شما با نقش «درخواست‌دهنده» فعال می‌شود تا بتوانید درخواست‌های خدمت خود را ثبت و در لحظه پیگیری کنید.
            </p>
          </div>

          <div className="md3-guide-list">
            {guidelines.map((item, idx) => (
              <div className="md3-guide-card" key={idx}>
                <div className="md3-guide-icon">{item.icon}</div>
                <div className="md3-guide-text">
                  <h4>{item.title}</h4>
                  <p>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* پنل فرم ثبت نام */}
        <section className="md3-reg-form-panel">
          <form onSubmit={submit}>
            <div className="md3-form-header">
              <div className="md3-logo-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                  />
                </svg>
              </div>
              <div>
                <h2 className="md3-form-title">ثبت‌نام در سامانه</h2>
                <p className="md3-form-desc">مشخصات هویتی و سازمانی خود را وارد نمایید</p>
              </div>
            </div>

            {error ? (
              <div className="md3-alert-error" role="alert">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            ) : null}

            <div className="md3-grid">
              <div className="md3-section-divider">اطلاعات هویتی و سازمانی</div>

              {/* نام و نام خانوادگی */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <input
                    id="fullName"
                    className="md3-input"
                    placeholder=" "
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    autoComplete="name"
                    required
                  />
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                  <label htmlFor="fullName" className="md3-label">
                    نام و نام خانوادگی
                  </label>
                </div>
              </div>

              {/* شماره پرسنلی */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <input
                    id="personnelNumber"
                    className="md3-input"
                    placeholder=" "
                    value={personnelNumber}
                    onChange={handlePersonnelNumberChange}
                    dir="ltr"
                    style={{ textAlign: 'right' }}
                    autoComplete="off"
                    pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,19}"
                    title="۳ تا ۲۰ کاراکتر؛ حروف انگلیسی، رقم، نقطه، خط تیره یا زیرخط و شروع با حرف یا رقم"
                    required
                  />
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"
                    />
                  </svg>
                  <label htmlFor="personnelNumber" className="md3-label">
                    شماره پرسنلی
                  </label>
                </div>
              </div>

              {/* درجه */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <input
                    id="rank"
                    className="md3-input"
                    placeholder="          مثال : ستوان دوم "
                    value={rank}
                    onChange={(event) => setRank(event.target.value)}
                    required
                  />
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                  <label htmlFor="rank" className="md3-label">
                    درجه
                  </label>
                </div>
              </div>

              {/* واحد سازمانی */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <select
                    id="unitId"
                    className="md3-select"
                    value={unitId}
                    onChange={(event) => setUnitId(event.target.value)}
                    disabled={unitsQuery.isLoading}
                    required
                  >
                    <option value="">
                      {unitsQuery.isLoading ? 'در حال بارگذاری واحدها…' : 'انتخاب واحد سازمانی'}
                    </option>
                    {(unitsQuery.data ?? []).map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.code ? `${unit.code} — ${unit.name}` : unit.name}
                      </option>
                    ))}
                  </select>
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    />
                  </svg>
                  <svg className="md3-select-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
               
                </div>
                {unitsQuery.error ? (
                  <span className="md3-helper-error">
                    بارگذاری فهرست واحدها انجام نشد؛ صفحه را دوباره باز کنید.
                  </span>
                ) : null}
              </div>

              <div className="md3-section-divider">تنظیمات امنیتی حساب</div>

              {/* رمز عبور */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <input
                    id="password"
                    className="md3-input md3-input-pass"
                    type={showPassword ? 'text' : 'password'}
                    placeholder=" "
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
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
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                        />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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

                {/* قرص‌های بررسی زنده پیچیدگی رمز */}
                <div className="md3-pass-rules">
                  <span className={`md3-rule-pill ${hasMinLen ? 'valid' : ''}`}>۸+ کاراکتر</span>
                  <span className={`md3-rule-pill ${hasUpper ? 'valid' : ''}`}>حرف بزرگ</span>
                  <span className={`md3-rule-pill ${hasLower ? 'valid' : ''}`}>حرف کوچک</span>
                  <span className={`md3-rule-pill ${hasNumber ? 'valid' : ''}`}>رقم</span>
                </div>
              </div>

              {/* تکرار رمز عبور */}
              <div className="md3-field">
                <div className="md3-input-wrapper">
                  <input
                    id="confirmPassword"
                    className="md3-input md3-input-pass"
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder=" "
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <svg className="md3-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <label htmlFor="confirmPassword" className="md3-label">
                    تکرار رمز عبور
                  </label>
                  <button
                    type="button"
                    className="md3-toggle-pass"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'مخفی کردن تکرار رمز عبور' : 'نمایش تکرار رمز عبور'}
                  >
                    {showConfirmPassword ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                        />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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

                {confirmPassword ? (
                  <div
                    className="md3-match-badge"
                    style={{ color: passwordsMatch ? '#047857' : '#dc2626' }}
                  >
                    <span>{passwordsMatch ? '✓ رمز عبور مطابقت دارد' : '✕ رمز عبور یکسان نیست'}</span>
                  </div>
                ) : null}
              </div>

              {/* باکس متریال کپچا */}
              <div className="md3-col-span-2">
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
              </div>

              {/* دکمه ایجاد حساب */}
              <div className="md3-col-span-2">
                <button
                  type="submit"
                  className="md3-submit-btn"
                  disabled={
                    isLoading ||
                    invalid ||
                    captchaLoading ||
                    !captchaData?.captchaId ||
                    !captchaCode
                  }
                >
                  {isLoading ? (
                    <>
                      <span className="md3-spinner" />
                      <span>در حال ایجاد حساب کاربری…</span>
                    </>
                  ) : (
                    <>
                      <span>ایجاد حساب کاربری</span>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="md3-login-link">
              قبلاً ثبت‌نام کرده‌اید؟ <Link to="/login">ورود به سامانه</Link>
            </p>
          </form>
        </section>
      </div>
    </div>
  )
}