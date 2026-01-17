import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token = searchParams.get('token')

  if (!token) {
    return NextResponse.json(
      { error: '인증 토큰이 필요합니다' },
      { status: 400 }
    )
  }

  const supabase = createServiceClient()

  // 토큰으로 관리자 조회
  const { data: admin, error: fetchError } = await supabase
    .from('admins')
    .select('id, email_verified, verification_token_expires_at')
    .eq('verification_token', token)
    .single()

  if (fetchError || !admin) {
    return NextResponse.json(
      { error: '유효하지 않은 인증 토큰입니다' },
      { status: 400 }
    )
  }

  const adminData = admin as {
    id: string
    email_verified: boolean
    verification_token_expires_at: string | null
  }

  // 이미 인증된 경우
  if (adminData.email_verified) {
    return NextResponse.json(
      { error: '이미 인증이 완료되었습니다' },
      { status: 400 }
    )
  }

  // 토큰 만료 확인
  if (adminData.verification_token_expires_at) {
    const expiresAt = new Date(adminData.verification_token_expires_at)
    if (expiresAt < new Date()) {
      return NextResponse.json(
        { error: '인증 토큰이 만료되었습니다. 다시 회원가입해주세요.' },
        { status: 400 }
      )
    }
  }

  // 인증 완료 처리
  const { error: updateError } = await supabase
    .from('admins')
    .update({
      email_verified: true,
      verification_token: null,
      verification_token_expires_at: null,
    } as never)
    .eq('id', adminData.id)

  if (updateError) {
    console.error('Email verification update error:', updateError)
    return NextResponse.json(
      { error: '인증 처리 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    success: true,
    message: '이메일 인증이 완료되었습니다. 로그인해주세요.',
  })
}
