import { useState, useEffect, useCallback } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_STORAGE_KEY = 'vetrie_pwa_install_dismissed'

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function isRunningStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(() => isRunningStandalone())
  const [dismissed, setDismissed] = useState(() => readDismissed())

  useEffect(() => {
    if (isInstalled || dismissed) {
      return
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      // Only intercept the native browser mini-infobar when we intend to display our custom banner
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [dismissed, isInstalled])

  const install = useCallback(async () => {
    if (!deferredPrompt) return false
    try {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      setDeferredPrompt(null)
      if (outcome === 'accepted') {
        setIsInstalled(true)
        return true
      }
      return false
    } catch {
      setDeferredPrompt(null)
      return false
    }
  }, [deferredPrompt])

  const dismiss = useCallback(() => {
    setDismissed(true)
    setDeferredPrompt(null)
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, 'true')
    } catch {
      // ignore storage failure
    }
  }, [])

  const canInstall = !!deferredPrompt && !isInstalled && !dismissed

  return { canInstall, isInstalled, install, dismiss }
}
