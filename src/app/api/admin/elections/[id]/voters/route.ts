import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/jwt'
import type { Database, ElectionStatus } from '@/types/database'

type VoterRow = Database['public']['Tables']['voters']['Row']
type VoterRegistrationRow = Database['public']['Tables']['voter_registrations']['Row']

interface RouteContext {
  params: Promise<{ id: string }>
}

interface VoterWithRegistration extends VoterRow {
  registration: {
    verified_at: string | null
    voted_at: string | null
  } | null
}

// 유권자 목록 조회
export async function GET(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('voter_registrations')
    .select(`
      id,
      verified_at,
      voted_at,
      created_at,
      voter:voters(id, name, phone)
    `)
    .eq('election_id', electionId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Voters fetch error:', error)
    return NextResponse.json({ error: '유권자 목록을 불러오는데 실패했습니다' }, { status: 500 })
  }

  const registrations = data as unknown as Array<{
    id: string
    verified_at: string | null
    voted_at: string | null
    created_at: string
    voter: { id: string; name: string; phone: string } | null
  }>

  // 투표율 계산
  const total = registrations?.length ?? 0
  const voted = registrations?.filter(v => v.voted_at !== null).length ?? 0
  const turnoutRate = total > 0 ? Math.round((voted / total) * 100 * 100) / 100 : 0

  return NextResponse.json({
    voters: registrations,
    stats: {
      total,
      voted,
      turnoutRate,
    },
  })
}

// 명부 업로드 (CSV)
export async function POST(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params

  try {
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
        { error: '작성 중인 선거에만 명부를 업로드할 수 있습니다' },
        { status: 400 }
      )
    }

    // CSV 데이터 파싱
    const body = await request.json()
    const { csvData } = body as { csvData: string }

    if (!csvData) {
      return NextResponse.json({ error: 'CSV 데이터가 필요합니다' }, { status: 400 })
    }

    const lines = csvData.trim().split('\n')
    if (lines.length < 2) {
      return NextResponse.json({ error: 'CSV 데이터가 비어있습니다' }, { status: 400 })
    }

    // 헤더 확인
    const header = lines[0].toLowerCase().replace(/\r/g, '')
    if (!header.includes('name') || !header.includes('phone')) {
      return NextResponse.json(
        { error: 'CSV 헤더에 name과 phone 컬럼이 필요합니다' },
        { status: 400 }
      )
    }

    const headerParts = header.split(',').map(h => h.trim())
    const nameIdx = headerParts.indexOf('name')
    const phoneIdx = headerParts.indexOf('phone')

    // 데이터 파싱
    const voterData: { name: string; phone: string }[] = []
    const errors: string[] = []

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].replace(/\r/g, '').trim()
      if (!line) continue

      const parts = line.split(',').map(p => p.trim())
      const name = parts[nameIdx]
      const phone = parts[phoneIdx]?.replace(/-/g, '') // 하이픈 제거

      if (!name || !phone) {
        errors.push(`${i + 1}번째 줄: 이름 또는 전화번호가 없습니다`)
        continue
      }

      // 전화번호 형식 검증
      if (!/^01[0-9]{8,9}$/.test(phone)) {
        errors.push(`${i + 1}번째 줄: 잘못된 전화번호 형식 (${phone})`)
        continue
      }

      voterData.push({ name, phone })
    }

    if (voterData.length === 0) {
      return NextResponse.json(
        { error: '유효한 유권자 데이터가 없습니다', details: errors },
        { status: 400 }
      )
    }

    // 중복 전화번호 확인
    const phones = voterData.map(v => v.phone)
    const uniquePhones = new Set(phones)
    if (phones.length !== uniquePhones.size) {
      return NextResponse.json(
        { error: 'CSV에 중복된 전화번호가 있습니다' },
        { status: 400 }
      )
    }

    // 기존 유권자 확인 및 생성
    let created = 0
    let skipped = 0

    for (const voter of voterData) {
      // 기존 voter 확인
      const { data: existingVoterData } = await supabase
        .from('voters')
        .select('id')
        .eq('phone', voter.phone)
        .single()

      let voterId: string

      // 없으면 생성
      if (!existingVoterData) {
        const { data: newVoter, error: createError } = await supabase
          .from('voters')
          .insert({ name: voter.name, phone: voter.phone } as never)
          .select('id')
          .single()

        if (createError || !newVoter) {
          console.error('Voter create error:', createError)
          continue
        }
        voterId = (newVoter as { id: string }).id
      } else {
        voterId = (existingVoterData as { id: string }).id
      }

      // 이미 등록된 유권자인지 확인
      const { data: existingReg } = await supabase
        .from('voter_registrations')
        .select('id')
        .eq('election_id', electionId)
        .eq('voter_id', voterId)
        .single()

      if (existingReg) {
        skipped++
        continue
      }

      // voter_registration 생성
      const { error: regError } = await supabase
        .from('voter_registrations')
        .insert({
          election_id: electionId,
          voter_id: voterId,
        } as never)

      if (regError) {
        console.error('Registration create error:', regError)
        continue
      }

      created++
    }

    return NextResponse.json({
      success: true,
      stats: {
        total: voterData.length,
        created,
        skipped,
        errors: errors.length,
      },
      errors: errors.length > 0 ? errors.slice(0, 10) : undefined, // 최대 10개만
    }, { status: 201 })
  } catch (error) {
    console.error('Voter upload error:', error)
    return NextResponse.json({ error: '명부 업로드 중 오류가 발생했습니다' }, { status: 500 })
  }
}

// 명부 전체 삭제
export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: '인증이 필요합니다' }, { status: 401 })
  }

  const { id: electionId } = await context.params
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
      { error: '작성 중인 선거의 명부만 삭제할 수 있습니다' },
      { status: 400 }
    )
  }

  const { error } = await supabase
    .from('voter_registrations')
    .delete()
    .eq('election_id', electionId)

  if (error) {
    console.error('Voter registrations delete error:', error)
    return NextResponse.json({ error: '명부 삭제에 실패했습니다' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
