import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { verifyElectionOwnership } from '@/lib/auth/ownership'
import { sendSms, formatVoteLinkMessage } from '@/lib/sms'
import type { SmsMessageType, SmsStatus } from '@/types/database'

interface RouteContext {
  params: Promise<{ id: string }>
}

interface SendLinkRequest {
  voter_ids?: string[]
  send_to?: 'all' | 'not_voted'
}

interface VoterRegistrationWithVoter {
  id: string
  voter_id: string
  voted_at: string | null
  voter: {
    id: string
    phone: string
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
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

  // open 상태만 발송 가능
  if (ownership.election!.status !== 'open') {
    return NextResponse.json(
      { error: '진행 중인 선거에만 링크를 발송할 수 있습니다' },
      { status: 400 }
    )
  }

  const supabase = createServiceClient()

  // 선거 제목 조회 (메시지 발송용)
  const { data: election } = await supabase
    .from('elections')
    .select('title')
    .eq('id', electionId)
    .single()

  const electionTitle = (election as { title: string } | null)?.title || '선거'

  const body = await request.json() as SendLinkRequest
  const { voter_ids, send_to } = body

  // 대상 유권자 조회
  let query = supabase
    .from('voter_registrations')
    .select(`
      id,
      voter_id,
      voted_at,
      voter:voters(id, phone)
    `)
    .eq('election_id', electionId)

  // voter_ids가 제공된 경우 해당 등록만 조회
  if (voter_ids && voter_ids.length > 0) {
    query = query.in('id', voter_ids)
  }

  const { data: registrations, error: regError } = await query

  if (regError) {
    console.error('Voter registrations fetch error:', regError)
    return NextResponse.json({ error: '유권자 목록 조회 실패' }, { status: 500 })
  }

  const allRegistrations = registrations as unknown as VoterRegistrationWithVoter[]

  // 미투표자만 필터링 (send_to가 'not_voted'이거나 voter_ids 없이 호출된 경우)
  let targetRegistrations = allRegistrations
  if (send_to === 'not_voted' || !voter_ids) {
    targetRegistrations = allRegistrations.filter(r => r.voted_at === null)
  }

  if (targetRegistrations.length === 0) {
    return NextResponse.json(
      { error: '발송 대상이 없습니다' },
      { status: 400 }
    )
  }

  // SMS 발송 및 이력 저장
  const message = formatVoteLinkMessage(electionTitle, electionId)
  let sentCount = 0
  let failedCount = 0

  for (const registration of targetRegistrations) {
    if (!registration.voter?.phone) {
      failedCount++
      continue
    }

    const result = await sendSms(registration.voter.phone, message)

    const logData = {
      election_id: electionId,
      voter_registration_id: registration.id,
      phone: registration.voter.phone,
      message_type: 'vote_link' as SmsMessageType,
      status: (result.success ? 'sent' : 'failed') as SmsStatus,
      error_message: result.error || null,
      sent_by: session.adminId,
    }

    // 발송 이력 저장
    const { error: logError } = await supabase
      .from('sms_logs')
      .insert(logData as never)

    if (logError) {
      console.error('SMS log insert error:', logError)
    }

    if (result.success) {
      sentCount++
    } else {
      failedCount++
    }
  }

  return NextResponse.json({
    success: true,
    sent: sentCount,
    failed: failedCount,
  })
}

// 발송 이력 조회
export async function GET(request: NextRequest, context: RouteContext) {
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

  const supabase = createServiceClient()

  // URL에서 voter_registration_id 파라미터 추출
  const { searchParams } = new URL(request.url)
  const voterRegistrationId = searchParams.get('voter_registration_id')

  let query = supabase
    .from('sms_logs')
    .select('*')
    .eq('election_id', electionId)
    .order('created_at', { ascending: false })

  if (voterRegistrationId) {
    query = query.eq('voter_registration_id', voterRegistrationId)
  }

  const { data, error } = await query.limit(100)

  if (error) {
    console.error('SMS logs fetch error:', error)
    return NextResponse.json({ error: '발송 이력 조회 실패' }, { status: 500 })
  }

  return NextResponse.json({ logs: data })
}
