import { useMemo } from 'react'
import { Icon } from './icons'

export function MultiSelect({ label, options, value, onChange, placeholder, hint }) {
  const selected = useMemo(() => new Set(value ?? []), [value])
  const items = useMemo(() => options ?? [], [options])

  return (
    <div className="field">
      <label>{label}</label>
      {items.length === 0 ? (
        <span className="muted">{placeholder ?? 'موردی وجود ندارد.'}</span>
      ) : (
        <div className="check-list">
          {items.map((option) => {
            const opts = typeof option === 'string' ? { id: option, label: option } : option
            const checked = selected.has(opts.id)
            return (
              <label key={String(opts.id)} className={`check-option${checked ? ' checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => {
                    const next = new Set(selected)
                    if (event.target.checked) next.add(opts.id)
                    else next.delete(opts.id)
                    onChange([...next])
                  }}
                />
                <span className="check-option-label">{opts.label}</span>
                {checked ? <Icon name="check" size={16} /> : null}
              </label>
            )
          })}
        </div>
      )}
      {hint && <span className="small muted">{hint}</span>}
    </div>
  )
}
