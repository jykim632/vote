import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { updateCandidateSchema } from '@/schemas/candidate'
import type { Database, ElectionStatus } from '@/types/database'

type CandidateRow = Database['public']['Tables']['candidates']['Row']

interface RouteContext {
  params: Promise<{ id: string; candidateId: string }>
}

// 후보자 상세 조회
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId, candidateId } = await context.params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('candidates')
    .select('*')
    .eq('id', candidateId)
    .eq('election_id', electionId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: '후보자를 찾을 수 없습니다' }, { status: 404 })
    }
    console.error('Candidate fetch error:', error)
    return NextResponse.json({ error: '후보자 조회에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ candidate: data as CandidateRow })
}

// 후보자 수정
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId, candidateId } = await context.params

  try {
    const body = await request.json()
    const parsed = updateCandidateSchema.safeParse(body)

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
        { error: '작성 중인 선거의 후보자만 수정할 수 있습니다' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase
      .from('candidates')
      .update(parsed.data as never)
      .eq('id', candidateId)
      .eq('election_id', electionId)
      .select()
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json({ error: '후보자를 찾을 수 없습니다' }, { status: 404 })
      }
      console.error('Candidate update error:', error)
      return NextResponse.json({ error: '후보자 수정에 실패했습니다' }, { status: 500 })
    }

    return NextResponse.json({ candidate: data as CandidateRow })
  } catch (error) {
    console.error('Candidate update error:', error)
    return NextResponse.json({ error: '후보자 수정 중 오류가 발생했습니다' }, { status: 500 })
  }
}

// 후보자 삭제
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId, candidateId } = await context.params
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
      { error: '작성 중인 선거의 후보자만 삭제할 수 있습니다' },
      { status: 400 }
    )
  }

  const { error } = await supabase
    .from('candidates')
    .delete()
    .eq('id', candidateId)
    .eq('election_id', electionId)

  if (error) {
    console.error('Candidate delete error:', error)
    return NextResponse.json({ error: '후보자 삭제에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
