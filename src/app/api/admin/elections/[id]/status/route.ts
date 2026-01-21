import { NextRequest, NextResponse } from 'next/server'

import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { verifyElectionOwnership } from '@/lib/auth/ownership'
import type { Database, ElectionStatus } from '@/types/database'

type ElectionRow = Database['public']['Tables']['elections']['Row']

interface RouteContext {
  params: Promise<{ id: string }>
}

const allowedTransitions: Record<ElectionStatus, ElectionStatus[]> = {
  draft: ['open'],
  open: ['closed'],
  closed: ['tallying'],
  tallying: ['completed'],
  completed: [],
}

async function countRows(table: 'candidates' | 'voter_registrations', electionId: string) {
  const supabase = createServiceClient()
  const { count, error } = await supabase
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('election_id', electionId)

  if (error) {
    throw error
  }

  return count ?? 0
}

// 선거 상태 변경
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params

  // 소유권 검증
  const ownership = await verifyElectionOwnership(electionId, session)
  if (!ownership.authorized) {
    return ownership.error!
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: '요청 본문이 올바르지 않습니다' }, { status: 400 })
  }

  const desiredStatus = (body as { status?: unknown })?.status
  if (typeof desiredStatus !== 'string') {
    return NextResponse.json({ error: 'status가 필요합니다' }, { status: 400 })
  }

  const fromStatus = ownership.election!.status as ElectionStatus
  const toStatus = desiredStatus as ElectionStatus

  const allowed = allowedTransitions[fromStatus] || []
  if (!allowed.includes(toStatus)) {
    return NextResponse.json(
      { error: `상태 변경이 허용되지 않습니다 (${fromStatus} -> ${toStatus})` },
      { status: 400 }
    )
  }

  // draft -> open: 기본 준비 상태 검증
  if (fromStatus === 'draft' && toStatus === 'open') {
    try {
      const [candidateCount, voterCount] = await Promise.all([
        countRows('candidates', electionId),
        countRows('voter_registrations', electionId),
      ])

      if (candidateCount === 0) {
        return NextResponse.json(
          { error: '후보자가 1명 이상 등록되어야 선거를 시작할 수 있습니다' },
          { status: 400 }
        )
      }

      if (voterCount === 0) {
        return NextResponse.json(
          { error: '유권자 명부가 1명 이상 등록되어야 선거를 시작할 수 있습니다' },
          { status: 400 }
        )
      }
    } catch (error) {
      console.error('Election status precheck error:', error)
      return NextResponse.json(
        { error: '선거 상태 변경 준비 검증에 실패했습니다' },
        { status: 500 }
      )
    }
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('elections')
    .update({ status: toStatus } as never)
    .eq('id', electionId)
    .select('*')
    .single()

  if (error || !data) {
    console.error('Election status update error:', error)
    return NextResponse.json({ error: '선거 상태 변경에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ election: data as ElectionRow })
}
