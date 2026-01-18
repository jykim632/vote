import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'
import { hashPassword } from '@/lib/auth/password'
import { sendEmail, formatVerificationEmail } from '@/lib/email'
import { adminRegisterSchema } from '@/schemas/auth'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = adminRegisterSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { email, password, name } = parsed.data
    const supabase = createServiceClient()

    // 이메일 중복 확인
    const { data: existing } = await supabase
      .from('admins')
      .select('id')
      .eq('email', email)
      .single()

    if (existing) {
      return NextResponse.json(
        { error: '이미 등록된 이메일입니다' },
        { status: 409 }
      )
    }

    // 비밀번호 해시
    const passwordHash = await hashPassword(password)

    // 인증 토큰 생성 (24시간 유효)
    const verificationToken = randomUUID()
    const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

    // 관리자 생성
    const { error: insertError } = await supabase
      .from('admins')
      .insert({
        email,
        password_hash: passwordHash,
        name,
        email_verified: false,
        verification_token: verificationToken,
        verification_token_expires_at: tokenExpiresAt,
      } as never)

    if (insertError) {
      console.error('Admin insert error:', insertError)
      return NextResponse.json(
        { error: '회원가입에 실패했습니다' },
        { status: 500 }
      )
    }

    // 인증 이메일 발송
    const { subject, body: emailBody, html } = formatVerificationEmail(name, verificationToken)
    const emailResult = await sendEmail(email, subject, emailBody, html)

    if (!emailResult.success) {
      console.error('Email send error:', emailResult.error)
      // 이메일 발송 실패해도 가입은 완료 (재발송 가능)
    }

    return NextResponse.json({
      success: true,
      message: '회원가입이 완료되었습니다. 이메일을 확인하여 인증을 완료해주세요.',
    }, { status: 201 })
  } catch (error) {
    console.error('Register error:', error)
    return NextResponse.json(
      { error: '회원가입 처리 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
