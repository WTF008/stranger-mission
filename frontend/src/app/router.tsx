import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { Home } from '../pages/Home'
import { Onboarding } from '../pages/Onboarding'
import { Profile } from '../pages/Profile'

function RequireOnboarding({ children }: { children: ReactNode }) {
  const done = useAuth((s) => s.user?.onboarding_completed)
  return done ? <>{children}</> : <Navigate to="/onboarding" replace />
}

export function AppRoutes() {
  const done = useAuth((s) => s.user?.onboarding_completed)
  return (
    <Routes>
      <Route path="/onboarding" element={done ? <Navigate to="/" replace /> : <Onboarding />} />
      <Route path="/" element={<RequireOnboarding><Home /></RequireOnboarding>} />
      <Route path="/profile" element={<RequireOnboarding><Profile /></RequireOnboarding>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
