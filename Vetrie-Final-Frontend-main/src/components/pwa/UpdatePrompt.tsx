import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui'

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setInterval(() => registration.update(), 60 * 60 * 1000)
      }
    },
  })

  if (!needRefresh) return null

  return (
    <div
      className="fixed top-14 left-4 right-4 z-50 flex items-center justify-between gap-3 rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-card)] px-4 py-3 shadow-lg lg:top-4 lg:left-auto lg:right-6 lg:max-w-md"
      style={{ marginTop: 'env(safe-area-inset-top)' }}
    >
      <p className="text-sm font-medium">A new version is available.</p>
      <div className="flex gap-2 shrink-0">
        <Button
          size="sm"
          onClick={() => updateServiceWorker(true)}
        >
          <RefreshCw className="h-3.5 w-3.5 mr-1" />
          Update
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
          Later
        </Button>
      </div>
    </div>
  )
}
