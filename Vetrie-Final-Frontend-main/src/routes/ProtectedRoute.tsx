import { Navigate, useLocation } from 'react-router-dom'
import { useAppSelector } from '@/hooks/useAppStore'
import { PageLoader } from '@/components/ui'
import { getPortalReturnSlug } from '@/features/auth/hooks/useAuth'

interface ProtectedRouteProps {
  children: React.ReactNode
  roles?: string[]
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth)
  const location = useLocation()

  if (isAuthenticated === undefined) {
    return <PageLoader />
  }

  if (!isAuthenticated) {
    const portalReturnSlug = getPortalReturnSlug()
    const target = portalReturnSlug
      ? `/school/${encodeURIComponent(portalReturnSlug)}/login`
      : '/login'
    return <Navigate to={target} state={{ from: location }} replace />
  }

  if (user?.mustChangePassword && location.pathname !== '/first-login-password') {
    return <Navigate to="/first-login-password" replace />
  }

  if (!user?.mustChangePassword && location.pathname === '/first-login-password') {
    if (user?.role === 'student') {
      return <Navigate to={user.studentId ? '/my-profile' : '/dashboard'} replace />
    }
    if ((user?.role === 'admin' || user?.role === 'principal') && user.isSetupCompleted === false) {
      return <Navigate to="/setup" replace />
    }
    return <Navigate to="/dashboard" replace />
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return <>{children}</>
}

export function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAppSelector((state) => state.auth)

  if (isAuthenticated) {
    if (user?.mustChangePassword) return <Navigate to="/first-login-password" replace />
    if (user?.role === 'super_admin') return <Navigate to="/super-admin" replace />
    if (user?.role === 'student') return <Navigate to={user.studentId ? '/my-profile' : '/dashboard'} replace />
    if ((user?.role === 'admin' || user?.role === 'principal') && user.isSetupCompleted === false) {
      return <Navigate to="/setup" replace />
    }
    return <Navigate to="/dashboard" replace />
  }

  return <>{children}</>
}
