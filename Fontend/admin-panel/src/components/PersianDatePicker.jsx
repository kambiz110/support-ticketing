import { useMemo } from 'react'
import DatePickerModule from 'react-multi-date-picker'
import DateObject from 'react-date-object'
import persian from 'react-date-object/calendars/persian'
import persian_fa from 'react-date-object/locales/persian_fa'

// react-multi-date-picker is published as CommonJS only. Depending on how the
// bundler applies CJS interop, the default export is either the picker itself
// or the module namespace that still carries it under `.default`; the dev
// server hands back the namespace, which React rejects as an element type.
const DatePicker = DatePickerModule?.default ?? DatePickerModule

const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/

// The API stores date-only values as UTC midnight (e.g. 2026-12-09T00:00:00.000Z).
// Reading only the first ten characters keeps the calendar day stable for every viewer timezone.
function toDateObject(value) {
  if (!value) return null

  const match = typeof value === 'string' ? value.match(DATE_PREFIX) : null
  if (!match) return null

  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (Number.isNaN(date.getTime())) return null

  return new DateObject({ date, calendar: persian, locale: persian_fa })
}

function dateObjectToIso(dateObject) {
  if (!dateObject) return ''

  // toDate() converts the Persian selection to a Gregorian local Date; Date.UTC then rebuilds
  // the same calendar day at UTC midnight, which is exactly what the backend expects.
  const date = dateObject.toDate()
  if (Number.isNaN(date.getTime())) return ''

  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString()
}

export default function PersianDatePicker({
  id,
  name,
  value,
  onChange,
  placeholder = 'انتخاب تاریخ',
  required = false,
  disabled = false,
}) {
  const selected = useMemo(() => toDateObject(value), [value])

  return (
    <DatePicker
      id={id}
      name={name}
      value={selected}
      onChange={(date) => onChange(date ? dateObjectToIso(date) : '')}
      calendar={persian}
      locale={persian_fa}
      format="YYYY/MM/DD"
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      editable={false}
      inputClass="rdp-input"
      containerClassName="rdp-container"
      calendarPosition="bottom-right"
      zIndex={70}
      portal
    />
  )
}
