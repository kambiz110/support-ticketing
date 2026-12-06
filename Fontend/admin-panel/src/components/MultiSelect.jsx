import { useMemo } from 'react'

export function MultiSelect({ label, options, value, onChange, placeholder, hint }) {
  const selected = useMemo(() => new Set(value ?? []), [value])
  const items = useMemo(() => options ?? [], [options])

  return (
    <div className="field">
      <label>{label}</label>
      <div className="row" style={{ flexDirection: 'column', gap: 8 }}>
        {items.length === 0 ? (
          <span className="muted">{placeholder ?? 'موردی وجود ندارد.'}</span>
        ) : (
          items.map((option) => {
            const opts = typeof option === 'string' ? { id: option, label: option } : option
            const checked = selected.has(opts.id)
            return (
              <label key={String(opts.id)} className="row" style={{ alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const next = new Set(selected)
                    if (e.target.checked) next.add(opts.id)
                    else next.delete(opts.id)
                    onChange([...next])
                  }}
                />
                <span>{opts.label}</span>
              </label>
            )
          })
        )}
      </div>
      {hint && <span className="small muted">{hint}</span>}
    </div>
  )
}
