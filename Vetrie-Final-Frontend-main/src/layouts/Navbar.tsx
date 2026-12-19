import { NavbarActions } from './NavbarActions'

interface NavbarProps {
  title?: string
  onMenuClick?: () => void
}

export function Navbar({ title }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 hidden h-16 items-center gap-4 border-b border-[#D5E6F2] bg-white/90 px-6 shadow-[0_4px_22px_-12px_rgba(6,29,53,0.08)] backdrop-blur-xl lg:flex">
      {title && (
        <h1 className="text-lg font-semibold tracking-tight text-[#0B1F3A]">
          {title}
        </h1>
      )}

      <div className="flex flex-1 items-center justify-between gap-4">
        <NavbarActions />
      </div>
    </header>
  )
}
