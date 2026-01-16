import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth/jwt'
import { createServiceClient } from '@/lib/supabase/server'
import type { AdminRole } from '@/types/database'

interface AdminInfo {
  id: string
  email: string
  name: string
  role: AdminRole
}

export async function GET() {
  const session = await getSession()

  if (!session) {
    return NextResponse.json(
      { error: '인증이 필요합니다' },
      { status: 401 }
    )
  }

  const supabase = createServiceClient()
  const { data: admin } = await supabase
    .from('admins')
    .select('id, email, name, role')
    .eq('id', session.adminId)
    .single<AdminInfo>()

  if (!admin) {
    return NextResponse.json(
      { error: '관리자를 찾을 수 없습니다' },
      { status: 404 }
    )
  }

  return NextResponse.json({ admin })
}
