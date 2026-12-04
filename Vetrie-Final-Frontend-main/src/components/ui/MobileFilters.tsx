import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useIsMobile } from '@/hooks/useIsMobile'
import { Button } from './Button'
import { Drawer } from './Drawer'
import { cn } from '@/utils/cn'

interface MobileFiltersProps {
  children: React.ReactNode
  title?: string
  activeCount?: number
  className?: string
}

export function MobileFilters({
  children,
  title = 'Filters',
  activeCount = 0,
  className,
}: MobileFiltersProps) {
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)

  if (!isMobile) {
    return <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn('h-9 shrink-0', className)}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal className="h-4 w-4 mr-1.5" />
        Filters
        {activeCount > 0 && (
          <span className="ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[10px] font-bold text-[var(--color-primary-foreground)]">
            {activeCount}
          </span>
        )}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description="Refine the list below"
        side="right"
        overlayClassName="z-[60]"
        className="z-[60] max-w-[min(22rem,92vw)]"
      >
        <div className="space-y-4 [&_button[role=combobox]]:w-full [&_input]:w-full [&_.w-28]:w-full [&_.w-32]:w-full [&_.w-36]:w-full [&_.w-44]:w-full [&_.w-56]:w-full [&_.mt-6]:!mt-0">
          {children}
        </div>
        <Button type="button" className="w-full mt-6" onClick={() => setOpen(false)}>
          Show Results
        </Button>
      </Drawer>
    </>
  )
}
