const faDate = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' })
const faDateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const faNumber = new Intl.NumberFormat('fa-IR')

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : faDate.format(date)
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : faDateTime.format(date)
}

export function formatNumber(value) {
  if (value === null || value === undefined || value === '') return '—'
  return faNumber.format(value)
}

export function formatHours(value) {
  if (value === null || value === undefined) return '—'
  return `${faNumber.format(value)} ساعت`
}

export function formatPercent(value) {
  if (value === null || value === undefined) return 'تعریف‌نشده'
  return `${faNumber.format(value)}٪`
}

// Two letters at most keeps avatars legible in narrow table rows.
export function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '؟'
  if (parts.length === 1) return parts[0].slice(0, 2)
  return `${parts[0][0]}${parts[parts.length - 1][0]}`
}
