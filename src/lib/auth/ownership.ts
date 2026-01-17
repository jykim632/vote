import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import type { AdminPayload } from './jwt'

interface OwnershipResult {
  authorized: boolean
  error?: NextResponse
  election?: {
    id: string
    created_by: string
    status: string
  }
}

/**
 * 선거 소유권 검증
 * - super_admin: 모든 선거 접근 가능
 * - admin: 자신이 생성한 선거만 접근 가능
 */
export async function verifyElectionOwnership(
  electionId: string,
  session: AdminPayload
): Promise<OwnershipResult> {
  const supabase = createServiceClient()

  const { data: election, error } = await supabase
    .from('elections')
    .select('id, created_by, status')
    .eq('id', electionId)
    .single()

  if (error || !election) {
    return {
      authorized: false,
      error: NextResponse.json(
        { error: '선거를 찾을 수 없습니다' },
        { status: 404 }
      ),
    }
  }

  const electionData = election as { id: string; created_by: string; status: string }

  // super_admin은 모든 선거 접근 가능
  if (session.role === 'super_admin') {
    return { authorized: true, election: electionData }
  }

  // 일반 admin은 자신이 생성한 선거만 접근 가능
  if (electionData.created_by !== session.adminId) {
    return {
      authorized: false,
      error: NextResponse.json(
        { error: '이 선거에 대한 접근 권한이 없습니다' },
        { status: 403 }
      ),
    }
  }

  return { authorized: true, election: electionData }
}
