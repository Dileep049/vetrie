import { Link } from 'react-router-dom'
import { Home } from 'lucide-react'
import { Button } from '@/components/ui'

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4">
      <p className="bg-gradient-to-r from-[#062B55] via-[#07547B] to-[#00C9CC] bg-clip-text text-8xl font-extrabold tracking-tight text-transparent opacity-30">
        404
      </p>
      <h1 className="mt-4 text-2xl font-bold text-[#071C3D]">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-[#4B6580]">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Button asChild className="mt-6">
        <Link to="/dashboard">
          <Home className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Link>
      </Button>
    </div>
  )
}
