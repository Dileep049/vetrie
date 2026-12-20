import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

interface DrawerProps {
  open: boolean
  onClose: () => void
  title?: React.ReactNode
  description?: string
  children: React.ReactNode
  side?: 'left' | 'right' | 'bottom'
  className?: string
  overlayClassName?: string
  headerClassName?: string
  closeButtonClassName?: string
  contentClassName?: string
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  side = 'right',
  className,
  overlayClassName,
  headerClassName,
  closeButtonClassName,
  contentClassName,
}: DrawerProps) {
  const sideVariants = {
    left: { x: '-100%' },
    right: { x: '100%' },
    bottom: { y: '100%' },
  }

  const positionClasses = {
    left: 'left-0 top-0 h-full w-full max-w-md',
    right: 'right-0 top-0 h-full w-full max-w-md',
    bottom: 'bottom-0 left-0 right-0 max-h-[85vh] rounded-t-2xl',
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={cn('fixed inset-0 z-[60] bg-[var(--color-tertiary-overlay)] backdrop-blur-sm', overlayClassName)}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            initial={sideVariants[side]}
            animate={{ x: 0, y: 0 }}
            exit={sideVariants[side]}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className={cn(
              'fixed z-[60] flex min-h-0 flex-col border border-[var(--color-border)] bg-[var(--color-card)] shadow-2xl',
              positionClasses[side],
              className,
            )}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? 'drawer-title' : undefined}
          >
            <div className={cn('flex items-center justify-between border-b border-[var(--color-border)] p-4', headerClassName)}>
              <div>
                {title && (
                  <h2 id="drawer-title" className="text-lg font-semibold">
                    {title}
                  </h2>
                )}
                {description && <p className="text-sm text-[var(--color-muted)] mt-0.5">{description}</p>}
              </div>
              <button
                onClick={onClose}
                className={cn('rounded-lg p-2 hover:bg-[var(--color-border)]/50 transition-colors cursor-pointer', closeButtonClassName)}
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain p-4', contentClassName)}>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
