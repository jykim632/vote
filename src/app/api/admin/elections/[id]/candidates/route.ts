import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { createCandidateSchema } from '@/schemas/candidate'
import type { Database, ElectionStatus } from '@/types/database'

type CandidateRow = Database['public']['Tables']['candidates']['Row']
type CandidateInsert = Database['public']['Tables']['candidates']['Insert']

interface RouteContext {
  params: Promise<{ id: string }>
}

// 후보자 목록 조회
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('candidates')
    .select('*')
    .eq('election_id', electionId)
    .order('display_order', { ascending: true })

  if (error) {
    console.error('Candidates fetch error:', error)
    return NextResponse.json({ error: '후보자 목록을 불러오는데 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ candidates: data as CandidateRow[] })
}

// 후보자 생성
export async function POST(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params

  try {
    const body = await request.json()
    const parsed = createCandidateSchema.safeParse({ ...body, election_id: electionId })

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const supabase = createServiceClient()

    // 선거 상태 확인
    const { data: election, error: electionError } = await supabase
      .from('elections')
      .select('status')
      .eq('id', electionId)
      .single()

    if (electionError || !election) {
      return NextResponse.json({ error: '선거를 찾을 수 없습니다' }, { status: 404 })
    }

    const status = (election as { status: ElectionStatus }).status
    if (status !== 'draft') {
      return NextResponse.json(
        { error: '작성 중인 선거에만 후보자를 추가할 수 있습니다' },
        { status: 400 }
      )
    }

    const insertData: CandidateInsert = {
      election_id: electionId,
      name: parsed.data.name,
      photo_url: parsed.data.photo_url || null,
      description: parsed.data.description || null,
      display_order: parsed.data.display_order,
    }

    const { data, error } = await supabase
      .from('candidates')
      .insert(insertData as never)
      .select()
      .single()

    if (error) {
      console.error('Candidate create error:', error)
      return NextResponse.json({ error: '후보자 생성에 실패했습니다' }, { status: 500 })
    }

    return NextResponse.json({ candidate: data as CandidateRow }, { status: 201 })
  } catch (error) {
    console.error('Candidate create error:', error)
    return NextResponse.json({ error: '후보자 생성 중 오류가 발생했습니다' }, { status: 500 })
  }
}
