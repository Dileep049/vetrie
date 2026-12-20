import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { ModalIllustration } from './ModalIllustration'
import { extractReactText, inferModalModule, type ModalModule } from './modalModuleUtils'

const DialogChromeContext = React.createContext<{
  hasGradientHeader: boolean
  setHasGradientHeader: (v: boolean) => void
  isFlush: boolean
  hideCloseButton?: boolean
} | null>(null)

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-[var(--color-tertiary-overlay)] backdrop-blur-sm',
      'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    hideCloseButton?: boolean
    preventOutsideClose?: boolean
    preventEscapeClose?: boolean
  }
>(({ className, children, hideCloseButton, preventOutsideClose, preventEscapeClose, onInteractOutside, onEscapeKeyDown, ...props }, ref) => {
  const [hasGradientHeader, setHasGradientHeader] = React.useState(false)
  const isFlush = Boolean(className && /\bp-0\b/.test(className))

  return (
    <DialogChromeContext.Provider value={{ hasGradientHeader, setHasGradientHeader, isFlush, hideCloseButton }}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          onInteractOutside={(event) => {
            if (preventOutsideClose) event.preventDefault()
            onInteractOutside?.(event)
          }}
          onEscapeKeyDown={(event) => {
            if (preventEscapeClose) event.preventDefault()
            onEscapeKeyDown?.(event)
          }}
          className={cn(
            'fixed left-[50%] top-[50%] z-50 flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] flex-col gap-4 overflow-y-auto overflow-x-hidden',
            'rounded-[26px] border border-[var(--color-border)] bg-[var(--color-card)] p-6 text-[var(--color-foreground)] shadow-[var(--shadow-xl)]',
            'duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out',
            'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            'data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%]',
            'data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]',
            className,
          )}
          {...props}
        >
          {children}

          {!hideCloseButton && !hasGradientHeader && (
            <DialogPrimitive.Close
              className="absolute right-4 top-4 z-30 flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full border border-[#D5E6F2] bg-white text-[#082B4C] shadow-md transition-all duration-150 hover:scale-105 hover:bg-[#EDF6FA] focus:outline-none focus:ring-2 focus:ring-[#00C9D2]"
              aria-label="Close modal"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogChromeContext.Provider>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

interface DialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode
  module?: ModalModule
}

const DialogHeader = ({ className, icon, module, children, ...props }: DialogHeaderProps) => {
  const ctx = React.useContext(DialogChromeContext)
  React.useEffect(() => {
    ctx?.setHasGradientHeader(true)
    return () => ctx?.setHasGradientHeader(false)
  }, [ctx])

  const inferredModule = module ?? inferModalModule(extractReactText(children))

  return (
    <div
      style={{ background: 'var(--color-brand-gradient-r)' }}
      className={cn(
        'relative shrink-0 overflow-hidden text-[var(--color-primary-foreground)] shadow-[0_8px_22px_-10px_var(--color-secondary-shadow)]',
        ctx?.isFlush ? 'px-6 py-5 pr-14' : '-mx-6 -mt-6 px-6 py-5 pr-14',
        'border-b border-white/12',
        className,
      )}
      {...props}
    >
      {/* Decorative dynamic wave inside modal header */}
      <svg
        aria-hidden="true"
        viewBox="0 0 380 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
      >
        <path d="M0,98 C85,48 185,112 380,35 L380,120 L0,120 Z" fill="var(--color-accent)" />
        <path d="M100,0 C190,48 275,12 380,58 L380,0 Z" fill="var(--color-accent-bright)" opacity="0.55" />
      </svg>

      <div className="relative z-10 flex items-center gap-4 text-left">
        {icon ? (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-[var(--color-accent-bright)] shadow-sm backdrop-blur-md">
            {icon}
          </div>
        ) : (
          <ModalIllustration module={inferredModule} />
        )}
        <div className="min-w-0 flex-1 space-y-1">{children}</div>
      </div>

      {!ctx?.hideCloseButton && (
        <DialogPrimitive.Close
          className="absolute right-4 top-4 z-30 flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full border border-white/90 bg-white text-[var(--color-secondary)] shadow-md transition-all duration-150 hover:scale-105 hover:bg-[var(--color-surface-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
          aria-label="Close modal"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}
DialogHeader.displayName = 'DialogHeader'

const DialogFooter = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const ctx = React.useContext(DialogChromeContext)
  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden flex flex-col-reverse gap-2.5 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] sm:flex-row sm:justify-end',
        ctx?.isFlush ? 'px-6 py-4' : '-mx-6 -mb-6 mt-2 px-6 py-4',
        className,
      )}
      {...props}
    >
      {/* Subtle decorative accent wave in bottom corners */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 72"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
      >
        <path d="M0,72 C95,28 190,65 400,20 L400,72 Z" fill="var(--color-primary)" />
      </svg>
      <div className="relative z-10 flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        {children}
      </div>
    </div>
  )
}
DialogFooter.displayName = 'DialogFooter'

const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-lg sm:text-xl font-extrabold leading-snug tracking-tight text-white', className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-xs sm:text-sm font-medium text-[#CBEFF4]', className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
