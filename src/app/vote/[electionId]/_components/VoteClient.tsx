'use client'

import { useState, useCallback } from 'react'

import { PhoneInputStep } from './PhoneInputStep'
import { TokenInputStep } from './TokenInputStep'
import { VoteStep } from './VoteStep'
import { CompletedStep } from './CompletedStep'
import { ErrorScreen } from './ErrorScreen'
import type { VoteStep as VoteStepType } from '@/schemas/vote'
import type { Election } from '@/schemas/election'
import type { Candidate } from '@/schemas/candidate'

interface VoteClientProps {
  election: Election
  candidates: Candidate[]
  initialError?: {
    type: 'already_voted' | 'not_in_period' | 'not_found'
    votedAt?: string
  }
  devInitialStep?: VoteStepType
}

interface VoteState {
  step: VoteStepType
  phone: string
  receiptId?: string
  submittedAt?: string
}

export function VoteClient({ election, candidates, initialError, devInitialStep }: VoteClientProps) {
  const [state, setState] = useState<VoteState>({
    step: devInitialStep || 'phone_input',
    phone: devInitialStep ? '010-0000-0000' : '',
  })

  // 초기 에러 상태면 에러 화면 표시
  if (initialError) {
    return (
      <ErrorScreen
        type={initialError.type}
        votedAt={initialError.votedAt}
        startAt={election.start_at ?? undefined}
        endAt={election.end_at ?? undefined}
      />
    )
  }

  // 전화번호 입력 -> SMS 발송
  const handlePhoneSubmit = useCallback(async (phone: string) => {
    const response = await fetch(`/api/vote/${election.id}/auth/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phone.replace(/-/g, '') }),
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.error || 'SMS 발송에 실패했습니다')
    }

    // 개발모드: dev_token이 있으면 자동 인증
    if (data.dev_token) {
      const verifyResponse = await fetch(`/api/vote/${election.id}/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.replace(/-/g, ''),
          token: data.dev_token,
        }),
      })

      if (!verifyResponse.ok) {
        const verifyError = await verifyResponse.json()
        throw new Error(verifyError.error || '자동 인증에 실패했습니다')
      }

      setState((prev) => ({
        ...prev,
        step: 'vote',
        phone,
      }))
      return
    }

    setState((prev) => ({
      ...prev,
      step: 'token_input',
      phone,
    }))
  }, [election.id])

  // 토큰 검증
  const handleTokenSubmit = useCallback(async (token: string) => {
    // TODO: API 호출 - 토큰 검증
    const response = await fetch(`/api/vote/${election.id}/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: state.phone.replace(/-/g, ''),
        token,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || '인증에 실패했습니다')
    }

    setState((prev) => ({
      ...prev,
      step: 'vote',
    }))
  }, [election.id, state.phone])

  // SMS 재발송
  const handleResend = useCallback(async () => {
    const response = await fetch(`/api/vote/${election.id}/auth/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: state.phone.replace(/-/g, '') }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || '재발송에 실패했습니다')
    }
  }, [election.id, state.phone])

  // 전화번호 다시 입력
  const handleBackToPhone = useCallback(() => {
    setState((prev) => ({
      ...prev,
      step: 'phone_input',
    }))
  }, [])

  // 투표 제출
  const handleVoteSubmit = useCallback(async (candidateIds: string[]) => {
    // TODO: 클라이언트 암호화 구현
    // 지금은 암호화 없이 테스트용으로 구현

    const response = await fetch(`/api/vote/${election.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        candidate_ids: candidateIds,
        // encrypted_payload: '...',
        // nonce: '...',
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || '투표 제출에 실패했습니다')
    }

    const result = await response.json()

    setState((prev) => ({
      ...prev,
      step: 'completed',
      receiptId: result.receipt_id,
      submittedAt: result.submitted_at,
    }))
  }, [election.id])

  // 단계별 렌더링
  switch (state.step) {
    case 'phone_input':
      return (
        <PhoneInputStep
          electionTitle={election.title}
          onSubmit={handlePhoneSubmit}
        />
      )

    case 'token_input':
      return (
        <TokenInputStep
          phone={state.phone}
          onSubmit={handleTokenSubmit}
          onResend={handleResend}
          onBack={handleBackToPhone}
        />
      )

    case 'vote':
      return (
        <VoteStep
          election={election}
          candidates={candidates}
          onSubmit={handleVoteSubmit}
        />
      )

    case 'completed':
      return (
        <CompletedStep
          receiptId={state.receiptId || 'UNKNOWN'}
          submittedAt={state.submittedAt || new Date().toISOString()}
        />
      )

    default:
      return <ErrorScreen type="general" />
  }
}
