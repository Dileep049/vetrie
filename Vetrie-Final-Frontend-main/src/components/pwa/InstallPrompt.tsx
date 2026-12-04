import { Download, X } from 'lucide-react'
import { usePwaInstall } from '@/hooks/usePwaInstall'
import { Button } from '@/components/ui'

export function InstallPrompt() {
  const { canInstall, install, dismiss } = usePwaInstall()

  if (!canInstall) return null

  return (
    <div
      className="fixed bottom-20 left-4 right-4 z-50 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-xl lg:bottom-6 lg:left-auto lg:right-6 lg:max-w-sm"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)]">
          <Download className="h-5 w-5 text-[var(--color-primary-foreground)]" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm">Install VETRIE</p>
          <p className="text-xs text-[var(--color-muted)] mt-0.5">
            Add to your home screen for quick access and offline support.
          </p>
          <div className="flex gap-2 mt-3">
            <Button size="sm" onClick={() => install()}>Install</Button>
            <Button size="sm" variant="outline" onClick={dismiss}>Not now</Button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-lg p-1 hover:bg-[var(--color-border)]/50 transition-colors"
          aria-label="Dismiss install prompt"
        >
          <X className="h-4 w-4 text-[var(--color-muted)]" />
        </button>
      </div>
    </div>
  )
}
