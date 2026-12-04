import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-[var(--ink-soft)]">{label}</span>
      {children}
      {hint ? <span className="text-xs text-[var(--ink-soft)]/70">{hint}</span> : null}
    </label>
  )
}

const controlClass =
  'w-full rounded-[var(--radius-sm)] border border-[var(--line)] bg-white/90 px-3 py-2.5 text-[var(--ink)] outline-none transition focus:border-[var(--teal)] focus:ring-2 focus:ring-[var(--teal-mist)]'

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={controlClass} {...props} />
}

export function TextSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={controlClass} {...props} />
}

export function ChipList({
  items,
  onRemove,
  onAdd,
  placeholder = 'Add item',
}: {
  items: string[]
  onRemove: (item: string) => void
  onAdd: (item: string) => void
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onRemove(item)}
            className="rounded-full border border-[var(--line)] bg-[var(--teal-mist)]/60 px-3 py-1 text-sm text-[var(--teal-deep)] transition hover:bg-[var(--accent-soft)]"
          >
            {item} ×
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const value = String(fd.get('chip') ?? '').trim()
          if (value) onAdd(value)
          e.currentTarget.reset()
        }}
      >
        <TextInput name="chip" placeholder={placeholder} />
        <button
          type="submit"
          className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--ink)] px-3 py-2 text-sm font-medium text-white"
        >
          Add
        </button>
      </form>
    </div>
  )
}
