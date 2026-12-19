import { NavbarActions } from './NavbarActions'

interface NavbarProps {
  title?: string
  onMenuClick?: () => void
}

export function Navbar({ title }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 hidden h-16 items-center gap-4 border-b border-[#D8E7F3] bg-white/82 px-6 shadow-[0_4px_22px_-10px_rgba(6,43,85,0.08)] backdrop-blur-xl lg:flex">
      {title && (
        <h1 className="text-lg font-semibold tracking-tight text-[#071C3D]">
          {title}
        </h1>
      )}

      <div className="flex flex-1 items-center justify-between gap-4">
        <NavbarActions />
      </div>
    </header>
  )
}
