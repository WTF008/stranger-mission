import { useQuery } from '@tanstack/react-query'
import { Navigate } from 'react-router-dom'
import { api } from '../services/api'
import { Splash } from './Splash'

/** "Team" tab: routes to the active team, the queue or the mission list. */
export function Play() {
  const q = useQuery({ queryKey: ['playState'], queryFn: api.playState, staleTime: 0 })
  if (!q.data || !q.isFetchedAfterMount) return <Splash />
  if (q.data.state === 'in_team') return <Navigate to={`/team/${q.data.team_id}`} replace />
  if (q.data.state === 'waiting') return <Navigate to="/queue" replace />
  return <Navigate to="/missions" replace />
}
