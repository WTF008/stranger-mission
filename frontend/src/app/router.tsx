import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { BottomNav } from '../components/common/BottomNav'
import { useAuth } from '../store/auth'
import { Home } from '../pages/Home'
import { Missions } from '../pages/Missions'
import { MissionDetails } from '../pages/MissionDetails'
import { Onboarding } from '../pages/Onboarding'
import { Play } from '../pages/Play'
import { Profile } from '../pages/Profile'
import { Queue } from '../pages/Queue'
import { TeamRoom } from '../pages/TeamRoom'
import { Splash } from '../pages/Splash'

// The admin area is loaded only for admins.
const AdminHome = lazy(() => import('../pages/admin/AdminHome').then((m) => ({ default: m.AdminHome })))
const AdminUser = lazy(() => import('../pages/admin/AdminUser').then((m) => ({ default: m.AdminUser })))
const AdminTeam = lazy(() => import('../pages/admin/AdminTeam').then((m) => ({ default: m.AdminTeam })))
const AdminMissionEdit = lazy(() => import('../pages/admin/AdminMission').then((m) => ({ default: m.AdminMissionEdit })))

function RequireOnboarding({ children }: { children: ReactNode }) {
  const done = useAuth((s) => s.user?.onboarding_completed)
  return done ? <>{children}</> : <Navigate to="/onboarding" replace />
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const isAdmin = useAuth((s) => s.user?.is_admin)
  return isAdmin ? <Suspense fallback={<Splash />}>{children}</Suspense> : <Navigate to="/" replace />
}

/** Main tabs with the bottom navigation bar. */
function TabsLayout() {
  return (
    <RequireOnboarding>
      <Outlet />
      <BottomNav />
    </RequireOnboarding>
  )
}

export function AppRoutes() {
  const done = useAuth((s) => s.user?.onboarding_completed)
  return (
    <Routes>
      <Route path="/onboarding" element={done ? <Navigate to="/" replace /> : <Onboarding />} />
      <Route element={<TabsLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/missions" element={<Missions />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/admin" element={<RequireAdmin><AdminHome /></RequireAdmin>} />
      </Route>
      <Route path="/play" element={<RequireOnboarding><Play /></RequireOnboarding>} />
      <Route path="/missions/:id" element={<RequireOnboarding><MissionDetails /></RequireOnboarding>} />
      <Route path="/queue" element={<RequireOnboarding><Queue /></RequireOnboarding>} />
      <Route path="/team/:id" element={<RequireOnboarding><TeamRoom /></RequireOnboarding>} />
      <Route path="/admin/missions/:id" element={<RequireAdmin><AdminMissionEdit /></RequireAdmin>} />
      <Route path="/admin/users/:id" element={<RequireAdmin><AdminUser /></RequireAdmin>} />
      <Route path="/admin/teams/:id" element={<RequireAdmin><AdminTeam /></RequireAdmin>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
