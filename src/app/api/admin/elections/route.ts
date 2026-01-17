import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { createElectionSchema } from '@/schemas/election'
import type { Database, ElectionStatus } from '@/types/database'

type ElectionRow = Database['public']['Tables']['elections']['Row']
type ElectionInsert = Database['public']['Tables']['elections']['Insert']

// 선거 목록 조회
export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const supabase = createServiceClient()

  // super_admin은 모든 선거 조회, 일반 admin은 자신이 생성한 선거만 조회
  let query = supabase
    .from('elections')
    .select('*')
    .order('created_at', { ascending: false })

  if (session.role !== 'super_admin') {
    query = query.eq('created_by', session.adminId)
  }

  const { data, error } = await query

  if (error) {
    console.error('Elections fetch error:', error)
    return NextResponse.json({ error: '선거 목록을 불러오는데 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ elections: data as ElectionRow[] })
}

// 선거 생성
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const parsed = createElectionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const insertData: ElectionInsert = {
      title: parsed.data.title,
      description: parsed.data.description,
      max_select: parsed.data.max_select,
      min_select: parsed.data.min_select,
      start_at: parsed.data.start_at,
      end_at: parsed.data.end_at,
      created_by: session.adminId,
    }

    const supabase = createServiceClient()
    const { data, error } = await supabase
      .from('elections')
      .insert(insertData as never)
      .select()
      .single()

    if (error) {
      console.error('Election create error:', error)
      return NextResponse.json({ error: '선거 생성에 실패했습니다' }, { status: 500 })
    }

    return NextResponse.json({ election: data as ElectionRow }, { status: 201 })
  } catch (error) {
    console.error('Election create error:', error)
    return NextResponse.json({ error: '선거 생성 중 오류가 발생했습니다' }, { status: 500 })
  }
}
