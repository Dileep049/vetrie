import { Download, X } from 'lucide-react'
import { usePwaInstall } from '@/hooks/usePwaInstall'
import { Button } from '@/components/ui'

export function InstallPrompt() {
  const { canInstall, install, dismiss } = usePwaInstall()

  if (!canInstall) return null

  return (
    <div
      className="fixed bottom-20 left-4 right-4 z-50 rounded-2xl border border-[#D5E5F1] bg-white/95 p-4 shadow-[0_20px_48px_-14px_rgba(6,43,85,0.22)] backdrop-blur-xl lg:bottom-6 lg:left-auto lg:right-6 lg:max-w-sm"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#062B55] via-[#07547B] to-[#00B4C2] text-white shadow-sm">
          <Download className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-[#071C3D]">Install Vetriea Eduverse</p>
          <p className="text-xs text-[#4B6580] mt-0.5">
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
          className="rounded-lg p-1 text-[#647D98] hover:bg-[#EAF4FA] hover:text-[#071C3D] transition-colors"
          aria-label="Dismiss install prompt"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
