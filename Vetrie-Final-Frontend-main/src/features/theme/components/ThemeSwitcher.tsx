import { Link } from 'react-router-dom'
import { Palette } from 'lucide-react'
import { Button } from '@/components/ui'

export function ThemeSwitcher() {
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Theme settings" asChild>
      <Link to="/settings/themes">
        <Palette className="h-4 w-4" />
      </Link>
    </Button>
  )
}
