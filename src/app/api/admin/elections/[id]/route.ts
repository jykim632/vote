import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import { verifyElectionOwnership } from '@/lib/auth/ownership'
import { updateElectionSchema } from '@/schemas/election'
import type { Database, ElectionStatus } from '@/types/database'

type ElectionRow = Database['public']['Tables']['elections']['Row']

interface RouteContext {
  params: Promise<{ id: string }>
}

// 선거 상세 조회
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id } = await context.params

  // 소유권 검증
  const ownership = await verifyElectionOwnership(id, session)
  if (!ownership.authorized) {
    return ownership.error!
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('elections')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    console.error('Election fetch error:', error)
    return NextResponse.json({ error: '선거 조회에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ election: data as ElectionRow })
}

// 선거 수정
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id } = await context.params

  // 소유권 검증
  const ownership = await verifyElectionOwnership(id, session)
  if (!ownership.authorized) {
    return ownership.error!
  }

  try {
    const body = await request.json()
    const parsed = updateElectionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: '입력값이 올바르지 않습니다', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    // 진행 중이거나 완료된 선거는 수정 제한
    if (ownership.election!.status !== 'draft') {
      return NextResponse.json(
        { error: '작성 중인 선거만 수정할 수 있습니다' },
        { status: 400 }
      )
    }

    const supabase = createServiceClient()
    const { data, error } = await supabase
      .from('elections')
      .update(parsed.data as never)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Election update error:', error)
      return NextResponse.json({ error: '선거 수정에 실패했습니다' }, { status: 500 })
    }

    return NextResponse.json({ election: data as ElectionRow })
  } catch (error) {
    console.error('Election update error:', error)
    return NextResponse.json({ error: '선거 수정 중 오류가 발생했습니다' }, { status: 500 })
  }
}

// 선거 삭제
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id } = await context.params

  // 소유권 검증
  const ownership = await verifyElectionOwnership(id, session)
  if (!ownership.authorized) {
    return ownership.error!
  }

  // 진행 중이거나 완료된 선거는 삭제 불가
  if (ownership.election!.status !== 'draft') {
    return NextResponse.json(
      { error: '작성 중인 선거만 삭제할 수 있습니다' },
      { status: 400 }
    )
  }

  const supabase = createServiceClient()
  const { error } = await supabase
    .from('elections')
    .delete()
    .eq('id', id)

  if (error) {
    console.error('Election delete error:', error)
    return NextResponse.json({ error: '선거 삭제에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
