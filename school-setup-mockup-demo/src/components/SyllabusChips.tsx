import { SYLLABUS_OPTIONS } from '../mock/catalog'

export function SyllabusChips({
  value,
  onChange,
}: {
  value: string[]
  onChange: (next: string[]) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {SYLLABUS_OPTIONS.map((opt) => {
        const on = value.includes(opt)
        const isLast = on && value.length === 1
        return (
          <button
            key={opt}
            type="button"
            disabled={isLast}
            title={isLast ? 'At least one syllabus is required' : undefined}
            onClick={() => onChange(on ? value.filter((v) => v !== opt) : [...value, opt])}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              on
                ? 'bg-[var(--teal)] text-white disabled:cursor-not-allowed'
                : 'border border-[var(--line)] bg-white text-[var(--ink-soft)] hover:border-[var(--teal)]'
            }`}
          >
            {opt}
          </button>
        )
      })}
    </div>
  )
}
