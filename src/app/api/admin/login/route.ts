import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { verifyPassword } from '@/lib/auth/password'
import { createToken } from '@/lib/auth/jwt'
import { adminLoginSchema } from '@/schemas/auth'
import type { AdminRole } from '@/types/database'

interface AdminRow {
  id: string
  email: string
  password_hash: string
  name: string
  role: AdminRole
  email_verified: boolean
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = adminLoginSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { email, password } = parsed.data
    const supabase = createServiceClient()

    const { data: admin, error } = await supabase
      .from('admins')
      .select('id, email, password_hash, name, role, email_verified')
      .eq('email', email)
      .single<AdminRow>()

    if (error || !admin) {
      return NextResponse.json(
        { error: '이메일 또는 비밀번호가 올바르지 않습니다' },
        { status: 401 }
      )
    }

    const isValid = await verifyPassword(password, admin.password_hash)
    if (!isValid) {
      return NextResponse.json(
        { error: '이메일 또는 비밀번호가 올바르지 않습니다' },
        { status: 401 }
      )
    }

    // 이메일 인증 확인
    if (!admin.email_verified) {
      return NextResponse.json(
        {
          error: '이메일 인증이 필요합니다. 가입 시 발송된 인증 메일을 확인해주세요.',
          code: 'EMAIL_NOT_VERIFIED'
        },
        { status: 403 }
      )
    }

    const token = await createToken({
      adminId: admin.id,
      email: admin.email,
      role: admin.role,
    })

    const response = NextResponse.json({
      success: true,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    })

    response.cookies.set('admin_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24, // 24시간
      path: '/',
    })

    return response
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json(
      { error: '로그인 처리 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
