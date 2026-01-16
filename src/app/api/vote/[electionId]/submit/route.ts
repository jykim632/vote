import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { voteSubmitSchema } from '@/schemas/vote'
import { jwtVerify } from 'jose'
import { randomUUID } from 'crypto'

interface RouteParams {
  params: Promise<{ electionId: string }>
}

interface ElectionRow {
  id: string
  status: string
  max_select: number
  min_select: number
  start_at: string | null
  end_at: string | null
}

interface RegistrationRow {
  id: string
  voter_id: string
  verified_at: string | null
  voted_at: string | null
}

interface VoterTokenPayload {
  visitorId: string
  electionId: string
  phone: string
}

// 유권자 토큰 검증
async function verifyVoterToken(token: string): Promise<VoterTokenPayload | null> {
  try {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET!)
    const { payload } = await jwtVerify(token, secret)
    return payload as unknown as VoterTokenPayload
  } catch {
    return null
  }
}

// 접수번호 생성 (ABC-123-XYZ 형식)
function generateReceiptId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // 혼동 방지: I, O 제외
  const nums = '0123456789'

  const part1 = Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  const part2 = Array.from({ length: 3 }, () => nums[Math.floor(Math.random() * nums.length)]).join('')
  const part3 = Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')

  return `${part1}-${part2}-${part3}`
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { electionId } = await params

  try {
    // 1. 유권자 토큰 확인
    const voterToken = request.cookies.get('voter_token')?.value
    if (!voterToken) {
      return NextResponse.json(
        { error: '인증이 필요합니다' },
        { status: 401 }
      )
    }

    const tokenPayload = await verifyVoterToken(voterToken)
    if (!tokenPayload || tokenPayload.electionId !== electionId) {
      return NextResponse.json(
        { error: '유효하지 않은 인증입니다' },
        { status: 401 }
      )
    }

    // 2. 요청 본문 파싱
    const body = await request.json()
    const parsed = voteSubmitSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { candidate_ids } = parsed.data
    const supabase = createServiceClient()

    // 3. 선거 정보 확인
    const { data: election, error: electionError } = await supabase
      .from('elections')
      .select('id, status, max_select, min_select, start_at, end_at')
      .eq('id', electionId)
      .single()

    if (electionError || !election) {
      return NextResponse.json(
        { error: '선거를 찾을 수 없습니다' },
        { status: 404 }
      )
    }

    const elec = election as ElectionRow

    if (elec.status !== 'open') {
      return NextResponse.json(
        { error: '현재 투표가 진행 중이지 않습니다' },
        { status: 400 }
      )
    }

    // 투표 기간 확인
    const now = new Date()
    if (elec.start_at && now < new Date(elec.start_at)) {
      return NextResponse.json(
        { error: '투표가 아직 시작되지 않았습니다' },
        { status: 400 }
      )
    }
    if (elec.end_at && now > new Date(elec.end_at)) {
      return NextResponse.json(
        { error: '투표가 종료되었습니다' },
        { status: 400 }
      )
    }

    // 4. 선택 수 검증
    if (candidate_ids.length < elec.min_select) {
      return NextResponse.json(
        { error: `최소 ${elec.min_select}명을 선택해주세요` },
        { status: 400 }
      )
    }
    if (candidate_ids.length > elec.max_select) {
      return NextResponse.json(
        { error: `최대 ${elec.max_select}명까지 선택 가능합니다` },
        { status: 400 }
      )
    }

    // 5. 후보자 유효성 검증
    const { data: candidates, error: candidatesError } = await supabase
      .from('candidates')
      .select('id')
      .eq('election_id', electionId)
      .in('id', candidate_ids)

    if (candidatesError) {
      return NextResponse.json(
        { error: '후보자 확인에 실패했습니다' },
        { status: 500 }
      )
    }

    if (!candidates || candidates.length !== candidate_ids.length) {
      return NextResponse.json(
        { error: '유효하지 않은 후보자가 포함되어 있습니다' },
        { status: 400 }
      )
    }

    // 6. 유권자 등록 확인 및 중복 투표 체크
    const { data: registration, error: regError } = await supabase
      .from('voter_registrations')
      .select('id, voter_id, verified_at, voted_at')
      .eq('election_id', electionId)
      .eq('voter_id', tokenPayload.visitorId)
      .single()

    if (regError || !registration) {
      return NextResponse.json(
        { error: '유권자 정보를 찾을 수 없습니다' },
        { status: 404 }
      )
    }

    const reg = registration as RegistrationRow

    if (!reg.verified_at) {
      return NextResponse.json(
        { error: '인증이 완료되지 않았습니다' },
        { status: 401 }
      )
    }

    if (reg.voted_at) {
      return NextResponse.json(
        { error: '이미 투표를 완료하셨습니다' },
        { status: 400 }
      )
    }

    // 7. 트랜잭션으로 투표 저장
    // TODO: 실제로는 암호화된 payload 저장. 현재는 개발용으로 평문 저장
    const encryptedPayload = JSON.stringify(candidate_ids) // 개발용
    const nonce = randomUUID() // 개발용

    // 7-1. EncryptedBallot 저장 (voter 정보 없음 - 비밀투표)
    const { error: ballotError } = await supabase
      .from('encrypted_ballots')
      .insert({
        election_id: electionId,
        encrypted_payload: encryptedPayload,
        nonce,
      } as never)

    if (ballotError) {
      console.error('Ballot insert error:', ballotError)
      return NextResponse.json(
        { error: '투표 저장에 실패했습니다' },
        { status: 500 }
      )
    }

    // 7-2. VoteReceipt 저장 (voter_id 있음 - 중복 방지용)
    const receiptId = generateReceiptId()
    const submittedAt = new Date().toISOString()

    const { error: receiptError } = await supabase
      .from('vote_receipts')
      .insert({
        id: randomUUID(),
        election_id: electionId,
        voter_id: reg.voter_id,
        submitted_at: submittedAt,
      } as never)

    if (receiptError) {
      console.error('Receipt insert error:', receiptError)
      // 이미 ballot이 저장됨 - 일관성 문제. 실제로는 트랜잭션 필요
      return NextResponse.json(
        { error: '투표 영수증 저장에 실패했습니다' },
        { status: 500 }
      )
    }

    // 7-3. voter_registration.voted_at 업데이트
    const { error: updateError } = await supabase
      .from('voter_registrations')
      .update({ voted_at: submittedAt } as never)
      .eq('id', reg.id)

    if (updateError) {
      console.error('Registration update error:', updateError)
    }

    // 8. 감사 로그
    await supabase.from('audit_logs').insert({
      election_id: electionId,
      action: 'vote_submitted',
      actor_type: 'voter',
      actor_id: reg.voter_id,
      details: { candidate_count: candidate_ids.length },
      ip_address: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
    } as never)

    // 9. 쿠키 삭제 (투표 완료 후)
    const response = NextResponse.json({
      success: true,
      message: '투표가 완료되었습니다',
      receipt_id: receiptId,
      submitted_at: submittedAt,
    })

    response.cookies.delete('voter_token')

    return response
  } catch (error) {
    console.error('Vote submit error:', error)
    return NextResponse.json(
      { error: '투표 처리 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
