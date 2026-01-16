import { notFound } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { VoteClient } from './_components/VoteClient'
import { ErrorScreen } from './_components/ErrorScreen'
import type { Election } from '@/schemas/election'
import type { Candidate } from '@/schemas/candidate'

interface VotePageProps {
  params: Promise<{ electionId: string }>
  searchParams: Promise<{ step?: string }>
}

export default async function VotePage({ params, searchParams }: VotePageProps) {
  const { electionId } = await params
  const { step: devStep } = await searchParams
  const supabase = await createClient()

  // 선거 정보 조회
  const { data: electionData, error: electionError } = await supabase
    .from('elections')
    .select('*')
    .eq('id', electionId)
    .single()

  if (electionError || !electionData) {
    notFound()
  }

  const election = electionData as Election

  // 투표 기간 검증
  const now = new Date()
  const startAt = election.start_at ? new Date(election.start_at) : null
  const endAt = election.end_at ? new Date(election.end_at) : null

  // 투표가 열려있지 않은 경우
  if (election.status !== 'open') {
    if (election.status === 'draft') {
      return (
        <main className="min-h-screen">
          <ErrorScreen
            type="not_in_period"
            title="투표가 아직 시작되지 않았습니다"
            startAt={election.start_at ?? undefined}
            endAt={election.end_at ?? undefined}
          />
        </main>
      )
    }

    if (election.status === 'closed' || election.status === 'tallying' || election.status === 'completed') {
      return (
        <main className="min-h-screen">
          <ErrorScreen
            type="not_in_period"
            title="투표가 종료되었습니다"
            message="이미 종료된 투표입니다"
          />
        </main>
      )
    }
  }

  // 투표 기간 체크
  if (startAt && now < startAt) {
    return (
      <main className="min-h-screen">
        <ErrorScreen
          type="not_in_period"
          title="투표가 아직 시작되지 않았습니다"
          startAt={election.start_at ?? undefined}
          endAt={election.end_at ?? undefined}
        />
      </main>
    )
  }

  if (endAt && now > endAt) {
    return (
      <main className="min-h-screen">
        <ErrorScreen
          type="not_in_period"
          title="투표가 종료되었습니다"
          startAt={election.start_at ?? undefined}
          endAt={election.end_at ?? undefined}
        />
      </main>
    )
  }

  // 후보자 목록 조회
  const { data: candidates, error: candidatesError } = await supabase
    .from('candidates')
    .select('*')
    .eq('election_id', electionId)
    .order('display_order', { ascending: true })

  if (candidatesError) {
    return (
      <main className="min-h-screen">
        <ErrorScreen type="general" message="후보자 목록을 불러올 수 없습니다" />
      </main>
    )
  }

  // 개발 모드에서만 step 파라미터 허용
  const isDev = process.env.NODE_ENV === 'development'
  const initialStep = isDev && devStep ? devStep as 'phone_input' | 'token_input' | 'vote' | 'completed' : undefined

  return (
    <main className="min-h-screen">
      <VoteClient
        election={election}
        candidates={(candidates || []) as Candidate[]}
        devInitialStep={initialStep}
      />
    </main>
  )
}
