import { Outlet } from 'react-router-dom'
import { motion } from 'framer-motion'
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
  useApplySchoolBranding()

  return (
    <div className="flex min-h-screen bg-[var(--color-background)]">
      <Sidebar />
      <MobileSidebar />

      <div className="flex flex-1 flex-col min-w-0">
        <MobileHeader />
        <Navbar />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8 pb-24 lg:pb-8">
            {breadcrumbs.length > 0 && (
              <div className="mb-6">
                <Breadcrumb items={breadcrumbs} />
              </div>
            )}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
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
