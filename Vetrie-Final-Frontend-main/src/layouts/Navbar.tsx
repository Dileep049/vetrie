import { NavbarActions } from './NavbarActions'

interface NavbarProps {
  title?: string
  onMenuClick?: () => void
}

export function Navbar({ title }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 hidden lg:flex h-16 items-center gap-4 border-b border-[var(--color-border)] bg-[var(--color-navbar)] px-6">
      {title && (
        <h1 className="text-lg font-semibold text-[var(--color-navbar-foreground)]">
          {title}
        </h1>
      )}

      <div className="flex-1 flex items-center justify-end gap-3">
        <NavbarActions />
      </div>
    </header>
  )
}
