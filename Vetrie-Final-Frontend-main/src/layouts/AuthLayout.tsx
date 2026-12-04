import { motion } from 'framer-motion'

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-[var(--color-dark)]">
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-secondary)]/30 to-transparent" />
        <div className="absolute top-1/4 -left-20 h-80 w-80 rounded-full bg-[var(--color-primary)]/10 blur-3xl" />
        <div className="absolute bottom-1/4 -right-20 h-96 w-96 rounded-full bg-[var(--color-primary)]/5 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-center px-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--color-primary)] mb-8">
              <span className="text-2xl font-bold text-[var(--color-primary-foreground)]">V</span>
            </div>
            <h1 className="text-4xl font-bold text-white mb-4">VETRIE</h1>
            <p className="text-lg text-white/70 max-w-md leading-relaxed">
              Enterprise School ERP Platform. Manage admissions, academics, HR, finance, and more — all in one place.
            </p>
            <div className="mt-12 grid grid-cols-2 gap-4 max-w-sm">
              {['Multi-Tenant', 'Role-Based Access', 'Real-time Analytics', 'Custom Themes'].map((feature) => (
                <div key={feature} className="flex items-center gap-2 text-sm text-white/60">
                  <div className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
                  {feature}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-6 bg-[var(--color-background)]">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}
