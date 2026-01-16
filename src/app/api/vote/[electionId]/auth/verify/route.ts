import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { authVerifySchema } from '@/schemas/vote'
import { SignJWT } from 'jose'

const MAX_ATTEMPTS = 5
const LOCKOUT_MINUTES = 10
const VOTER_TOKEN_EXPIRY_MINUTES = 30

interface RouteParams {
  params: Promise<{ electionId: string }>
}

interface RegistrationRow {
  id: string
  voter_id: string
  token: string | null
  token_expires_at: string | null
  verified_at: string | null
  voted_at: string | null
  voters: { phone: string }
}

// 유권자용 JWT 생성
async function createVoterToken(payload: {
  visitorId: string
  electionId: string
  phone: string
}): Promise<string> {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET!)

  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${VOTER_TOKEN_EXPIRY_MINUTES}m`)
    .sign(secret)
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { electionId } = await params

  try {
    const body = await request.json()
    const parsed = authVerifySchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { phone, token } = parsed.data
    const supabase = createServiceClient()

    // 1. 유권자 등록 조회
    const { data: registration, error: regError } = await supabase
      .from('voter_registrations')
      .select(`
        id,
        voter_id,
        token,
        token_expires_at,
        verified_at,
        voted_at,
        voters!inner(phone)
      `)
      .eq('election_id', electionId)
      .eq('voters.phone', phone)
      .single()

    if (regError || !registration) {
      return NextResponse.json(
        { error: '인증 정보를 찾을 수 없습니다' },
        { status: 404 }
      )
    }

    const reg = registration as RegistrationRow

    // 2. 이미 투표한 경우
    if (reg.voted_at) {
      return NextResponse.json(
        { error: '이미 투표를 완료하셨습니다' },
        { status: 400 }
      )
    }

    // 3. 토큰 없음 (발급 안 됨)
    if (!reg.token || !reg.token_expires_at) {
      return NextResponse.json(
        { error: '인증번호가 발급되지 않았습니다. 다시 요청해주세요' },
        { status: 400 }
      )
    }

    // 4. 토큰 만료 확인
    if (new Date() > new Date(reg.token_expires_at)) {
      return NextResponse.json(
        { error: '인증번호가 만료되었습니다. 다시 요청해주세요' },
        { status: 400 }
      )
    }

    // 5. 토큰 일치 확인
    if (reg.token !== token) {
      // TODO: 시도 횟수 카운트 및 잠금 처리
      await supabase.from('audit_logs').insert({
        election_id: electionId,
        action: 'auth_verify_failed',
        actor_type: 'voter',
        actor_id: reg.voter_id,
        details: { reason: 'invalid_token' },
        ip_address: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
      } as never)

      return NextResponse.json(
        { error: '인증번호가 일치하지 않습니다' },
        { status: 400 }
      )
    }

    // 6. 인증 성공 - verified_at 업데이트 및 토큰 무효화
    const { error: updateError } = await supabase
      .from('voter_registrations')
      .update({
        verified_at: new Date().toISOString(),
        token: null, // 토큰 무효화
        token_expires_at: null,
      } as never)
      .eq('id', reg.id)

    if (updateError) {
      console.error('Verification update error:', updateError)
      return NextResponse.json(
        { error: '인증 처리에 실패했습니다' },
        { status: 500 }
      )
    }

    // 7. 유권자용 JWT 발급
    const voterToken = await createVoterToken({
      visitorId: reg.voter_id,
      electionId,
      phone,
    })

    // 8. 감사 로그
    await supabase.from('audit_logs').insert({
      election_id: electionId,
      action: 'auth_verify_success',
      actor_type: 'voter',
      actor_id: reg.voter_id,
      details: { phone: phone.slice(0, 3) + '****' + phone.slice(-4) },
      ip_address: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
    } as never)

    // 9. 응답 (쿠키에 토큰 설정)
    const response = NextResponse.json({
      success: true,
      message: '인증이 완료되었습니다',
    })

    response.cookies.set('voter_token', voterToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: VOTER_TOKEN_EXPIRY_MINUTES * 60,
      path: '/', // API와 프론트 모두 접근 가능하도록 (JWT에 electionId 포함되어 있어 타 선거 사용 불가)
    })

    return response
  } catch (error) {
    console.error('Auth verify error:', error)
    return NextResponse.json(
      { error: '인증 처리 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
