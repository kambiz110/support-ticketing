const PRESETS = [0, 25, 50, 75, 100]

function toFa(value) {
  return Number(value).toLocaleString('fa-IR')
}

function captionFor(percent) {
  if (percent === null) {
    return 'اختیاری — نوار را حرکت دهید یا یک درصد پیشنهادی را انتخاب کنید.'
  }
  if (percent === 0) return 'هنوز پیشرفتی ثبت نشده است.'
  if (percent < 25) return 'شروع کار'
  if (percent < 50) return 'در حال پیشرفت'
  if (percent < 75) return 'بیش از نیمه‌ی راه'
  if (percent < 100) return 'نزدیک به تکمیل'
  return 'تکمیل‌شده'
}

/**
 * Material 3 styled progress slider. Keeps the form contract (string value, empty means
 * "not reported") while giving the user a filled track, live percentage and quick presets.
 */
export default function ProgressSlider({ value, onChange, disabled = false, name }) {
  const numeric =
    value === '' || value === null || value === undefined
      ? null
      : Math.max(0, Math.min(100, Math.round(Number(value))))
  const percent = numeric ?? 0
  const hasValue = numeric !== null

  const apply = (next) => {
    if (disabled) return
    onChange(next === '' ? '' : String(next))
  }

  return (
    <div className={`md-progress-slider${hasValue ? ' has-value' : ''}${disabled ? ' is-disabled' : ''}`}>
      <div className="md-progress-head">
        <div className="md-progress-readout" aria-hidden="true">
          <span className="md-progress-number">{hasValue ? toFa(percent) : '—'}</span>
          <span className="md-progress-unit">{hasValue ? '٪' : ''}</span>
        </div>
        <div className="md-progress-meta">
          <span className="md-progress-caption">{captionFor(numeric)}</span>
          {hasValue ? (
            <button type="button" className="md-progress-clear" onClick={() => apply('')} disabled={disabled}>
              حذف مقدار
            </button>
          ) : null}
        </div>
      </div>

      <div className="md-slider">
        <span className="md-slider-track" aria-hidden="true">
          <span className="md-slider-fill" style={{ width: `${percent}%` }} />
        </span>
        <input
          type="range"
          className="md-slider-input"
          min="0"
          max="100"
          step="1"
          value={percent}
          onChange={(event) => apply(event.target.value)}
          disabled={disabled}
          name={name}
          aria-label="درصد پیشرفت"
          aria-valuetext={hasValue ? `${toFa(percent)} درصد` : 'بدون مقدار'}
        />
        <span className="md-slider-glow" style={{ left: `${percent}%` }} aria-hidden="true" />
      </div>

      <div className="md-progress-presets" role="group" aria-label="درصدهای پیشنهادی">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`md-progress-preset${numeric === preset ? ' is-selected' : ''}`}
            aria-pressed={numeric === preset}
            onClick={() => apply(preset)}
            disabled={disabled}
          >
            {toFa(preset)}٪
          </button>
        ))}
      </div>
    </div>
  )
}
