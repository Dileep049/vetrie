import { NavbarActions } from './NavbarActions'
import { SchoolIdentityBadge } from './SchoolIdentityBadge'

interface NavbarProps {
  title?: string
  onMenuClick?: () => void
}

export function Navbar({ title }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 hidden h-16 items-center gap-4 border-b border-[var(--color-border)] bg-[var(--color-navbar)] px-6 shadow-[var(--shadow-sm)] backdrop-blur-xl transition-colors duration-200 lg:flex">
      {title && (
        <h1 className="text-lg font-semibold tracking-tight text-[var(--color-navbar-foreground)]">
          {title}
        </h1>
      )}

      <SchoolIdentityBadge />

      <div className="flex flex-1 items-center justify-between gap-4">
        <NavbarActions />
      </div>
    </header>
  )
}
