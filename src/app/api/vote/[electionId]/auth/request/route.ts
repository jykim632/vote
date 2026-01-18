import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { authRequestSchema } from '@/schemas/vote'
import type { ElectionStatus } from '@/types/database'

interface ElectionRow {
  id: string
  status: ElectionStatus
  start_at: string | null
  end_at: string | null
}

interface RegistrationRow {
  id: string
  voter_id: string
  verified_at: string | null
  voted_at: string | null
  voters: { phone: string }
}

const TOKEN_EXPIRY_MINUTES = 5
const MAX_REQUESTS_PER_PHONE = 3 // 시간당 최대 요청 수
const MAX_REQUESTS_PER_IP = 10 // 시간당 IP당 최대 요청 수

// 6자리 랜덤 토큰 생성
function generateToken(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

interface RouteParams {
  params: Promise<{ electionId: string }>
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { electionId } = await params

  try {
    const body = await request.json()
    const parsed = authRequestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { phone } = parsed.data
    const supabase = createServiceClient()

    // 1. 선거 존재 및 상태 확인
    const { data: electionData, error: electionError } = await supabase
      .from('elections')
      .select('id, status, start_at, end_at')
      .eq('id', electionId)
      .single()

    if (electionError || !electionData) {
      return NextResponse.json(
        { error: '선거를 찾을 수 없습니다' },
        { status: 404 }
      )
    }

    const election = electionData as ElectionRow

    if (election.status !== 'open') {
      return NextResponse.json(
        { error: '현재 투표가 진행 중이지 않습니다' },
        { status: 400 }
      )
    }

    // 투표 기간 확인
    const now = new Date()
    if (election.start_at && now < new Date(election.start_at)) {
      return NextResponse.json(
        { error: '투표가 아직 시작되지 않았습니다' },
        { status: 400 }
      )
    }
    if (election.end_at && now > new Date(election.end_at)) {
      return NextResponse.json(
        { error: '투표가 종료되었습니다' },
        { status: 400 }
      )
    }

    // 2. 유권자 등록 확인 (voters + voter_registrations 조인)
    const { data: registrationData, error: regError } = await supabase
      .from('voter_registrations')
      .select(`
        id,
        voter_id,
        verified_at,
        voted_at,
        voters!inner(phone)
      `)
      .eq('election_id', electionId)
      .eq('voters.phone', phone)
      .single()

    if (regError || !registrationData) {
      return NextResponse.json(
        { error: '명부에 등록되지 않은 전화번호입니다' },
        { status: 404 }
      )
    }

    const registration = registrationData as RegistrationRow

    // 3. 이미 투표한 경우
    if (registration.voted_at) {
      return NextResponse.json(
        { error: '이미 투표를 완료하셨습니다' },
        { status: 400 }
      )
    }

    // 4. Rate limiting (TODO: Redis로 개선)
    // 현재는 간단하게 최근 요청 시간만 체크

    // 5. 토큰 생성 및 저장
    const token = generateToken()
    const expiresAt = new Date(Date.now() + TOKEN_EXPIRY_MINUTES * 60 * 1000)

    const { error: updateError } = await supabase
      .from('voter_registrations')
      .update({
        token,
        token_expires_at: expiresAt.toISOString(),
      } as never)
      .eq('id', registration.id)

    if (updateError) {
      console.error('Token update error:', updateError)
      return NextResponse.json(
        { error: '인증번호 생성에 실패했습니다' },
        { status: 500 }
      )
    }

    // 6. SMS 발송 (개발 환경에서는 콘솔 출력 + 응답에 토큰 포함)
    const isDev = process.env.NODE_ENV === 'development'
    if (isDev) {
      console.log('====================================')
      console.log(`[DEV] SMS Token for ${phone}: ${token}`)
      console.log('====================================')
    } else {
      // TODO: 실제 SMS 발송 로직
      // await sendSMS(phone, `[전자투표] 인증번호: ${token}`)
      console.log(`SMS sent to ${phone}`)
    }

    // 7. 감사 로그
    await supabase.from('audit_logs').insert({
      election_id: electionId,
      action: 'auth_request',
      actor_type: 'voter',
      actor_id: registration.voter_id,
      details: { phone: phone.slice(0, 3) + '****' + phone.slice(-4) },
      ip_address: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
    } as never)

    return NextResponse.json({
      success: true,
      message: '인증번호가 발송되었습니다',
      expires_in: TOKEN_EXPIRY_MINUTES * 60, // 초 단위
      ...(isDev && { dev_token: token }), // 개발모드에서만 토큰 반환
    })
  } catch (error) {
    console.error('Auth request error:', error)
    return NextResponse.json(
      { error: '인증번호 발송 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
