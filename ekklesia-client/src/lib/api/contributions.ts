import apiClient from './client'

export type ContributionType = 'Tithe' | 'Offering' | 'Donation' | 'Firstfruit' | 'Covenant'

export const CONTRIBUTION_TYPES: ContributionType[] = [
  'Tithe',
  'Offering',
  'Donation',
  'Firstfruit',
  'Covenant',
]

export interface ChurchService {
  id: number
  service_type: string
  scheduled_at: string | null
  status: string
  church_id: number
  has_attendance_report: boolean
  has_contributions: boolean
}

export interface CreateContributionPayload {
  type: ContributionType
  service_id: number
  amount: number
  currency?: string
  notes?: string
}

/** Services for the current user's church (used as the target for offerings). */
export async function listChurchServices(): Promise<ChurchService[]> {
  const { data } = await apiClient.get<{ services: ChurchService[] }>('/api/v1/services', {
    params: { per_page: 100 },
  })
  return data.services
}

export async function createContribution(payload: CreateContributionPayload): Promise<void> {
  await apiClient.post('/api/v1/contributions', { contribution: payload })
}
