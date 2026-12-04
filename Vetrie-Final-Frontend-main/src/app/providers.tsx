import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/integration/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { store, persistor } from '@/store'
import { router } from '@/routes'
import { ThemeProvider } from '@/contexts/ThemeProvider'
import { TooltipProvider, PageLoader } from '@/components/ui'
import { OfflineBanner } from '@/components/pwa/OfflineBanner'
import { InstallPrompt } from '@/components/pwa/InstallPrompt'
import { UpdatePrompt } from '@/components/pwa/UpdatePrompt'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
      networkMode: 'offlineFirst',
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
})

export function AppProviders() {
  return (
    <Provider store={store}>
      <PersistGate loading={<PageLoader />} persistor={persistor}>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <TooltipProvider delayDuration={200}>
              <OfflineBanner />
              <UpdatePrompt />
              <RouterProvider router={router} />
              <InstallPrompt />
              <Toaster
                position="top-center"
                containerClassName="!top-safe"
                toastOptions={{
                  duration: 4000,
                  style: {
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '12px',
                    fontSize: '14px',
                    maxWidth: '90vw',
                  },
                  success: {
                    iconTheme: { primary: 'var(--color-success)', secondary: '#fff' },
                  },
                  error: {
                    iconTheme: { primary: 'var(--color-danger)', secondary: '#fff' },
                  },
                }}
              />
            </TooltipProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </PersistGate>
    </Provider>
  )
}
