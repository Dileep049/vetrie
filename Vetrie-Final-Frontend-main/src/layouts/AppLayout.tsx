import { Outlet, useLocation } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Sidebar } from './Sidebar'
import { Navbar } from './Navbar'
import { MobileBottomNav, MobileHeader } from './MobileNav'
import { MobileSidebar } from './MobileSidebar'
import { Breadcrumb } from '@/components/ui'
import { useBreadcrumbs } from '@/hooks/useBreadcrumbs'
import { SetupGate } from '@/features/setup/components/SetupGate'
import { useApplySchoolBranding } from '@/features/setup/hooks/useSchoolBranding'

export function AppLayout() {
  const breadcrumbs = useBreadcrumbs()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  useApplySchoolBranding()

  return (
    <div className="flex min-h-dvh bg-[var(--color-background)] text-[var(--color-foreground)] transition-colors duration-200">
      <Sidebar />
      <MobileSidebar />

      <div className="flex flex-1 flex-col min-w-0">
        <MobileHeader />
        <Navbar />

        <main className="flex-1 overflow-y-auto overflow-x-clip">
          <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-10">
            {breadcrumbs.length > 0 && (
              <div className="mb-5">
                <Breadcrumb items={breadcrumbs} />
              </div>
            )}
            <motion.div
              key={location.pathname}
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' }}
            >
              <SetupGate>
                <Outlet />
              </SetupGate>
            </motion.div>
          </div>
        </main>

        <MobileBottomNav />
      </div>
    </div>
  )
}
