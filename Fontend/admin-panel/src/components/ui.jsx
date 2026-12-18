import { useEffect, useRef } from 'react'
import { label, tone } from '../lib/statusMaps'
import { Icon } from './icons'

export function Badge({ map, value }) {
  return <span className={`badge badge-${tone(map, value)}`}>{label(map, value)}</span>
}

export function Card({ title, action, children }) {
  return (
    <section className="card">
      {(title || action) && (
        <div className="card-head">
          {title ? <h2>{title}</h2> : <span />}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Stat({ label: text, value, note }) {
  return (
    <div className="stat">
      <div className="stat-label">{text}</div>
      <div className="stat-value">{value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
    </div>
  )
}

export function Field({ label: text, hint, icon, className = '', style, children }) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`} style={style}>
      <label>
        {icon ? <Icon name={icon} size={15} className="field-icon" /> : null}
        {text}
      </label>
      {children}
      {hint ? <span className="small muted">{hint}</span> : null}
    </div>
  )
}

export function Empty({ children = 'موردی برای نمایش وجود ندارد.' }) {
  return <div className="empty">{children}</div>
}

export function Spinner() {
  return (
    <div className="row" style={{ padding: '24px', justifyContent: 'center' }} role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">در حال بارگذاری…</span>
    </div>
  )
}

export function ErrorAlert({ error }) {
  if (!error) return null
  const detail = error?.data?.detail || error?.data?.title || 'خطا در ارتباط با سرور'
  return (
    <div className="alert alert-error" role="alert">
      <Icon name="alert" size={18} />
      <span>{detail}</span>
    </div>
  )
}

export function InfoAlert({ children }) {
  return (
    <div className="alert alert-info" role="status">
      <Icon name="info" size={18} />
      <span>{children}</span>
    </div>
  )
}

export function Modal({ title, subtitle, icon, size, onClose, children }) {
  const dialogRef = useRef(null)

  // Escape closes the dialog and focus moves into it, so keyboard users are never trapped behind the scrim.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    dialogRef.current?.querySelector('input, select, textarea, button')?.focus()
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`modal${size === 'lg' ? ' modal-lg' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          {icon ? (
            <span className="modal-icon" aria-hidden="true">
              <Icon name={icon} size={22} />
            </span>
          ) : null}
          <div className="modal-head-text">
            <h2>{title}</h2>
            {subtitle ? <p className="small muted">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="بستن" title="بستن">
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Snackbar({ message, tone: kind = 'success', onClose }) {
  if (!message) return null

  return (
    <div className={`snackbar snackbar-${kind}`} role="status">
      <Icon name={kind === 'error' ? 'alert' : 'check'} size={18} />
      <span>{message}</span>
      <button type="button" className="icon-btn" onClick={onClose} aria-label="بستن پیام" title="بستن">
        <Icon name="close" size={15} />
      </button>
    </div>
  )
}

export function Pagination({ page, pageSize, totalCount, onChange }) {
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1
  return (
    <div className="pagination">
      <span className="small muted">
        صفحه {page} از {totalPages} — مجموع {totalCount} مورد
      </span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        قبلی
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        بعدی
      </button>
    </div>
  )
}
