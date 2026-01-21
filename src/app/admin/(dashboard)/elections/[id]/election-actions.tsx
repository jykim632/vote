'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmModal } from '@/components/ui/confirm-modal'
import type { ElectionStatus } from '@/types/database'

interface ElectionActionsProps {
  electionId: string
  status: ElectionStatus
}

export function ElectionActions({ electionId, status }: ElectionActionsProps) {
  const router = useRouter()

  const [candidateCount, setCandidateCount] = useState<number | null>(null)
  const [voterCount, setVoterCount] = useState<number | null>(null)
  const [loadingCounts, setLoadingCounts] = useState(false)
  const [updating, setUpdating] = useState(false)

  const [startModalOpen, setStartModalOpen] = useState(false)
  const [closeModalOpen, setCloseModalOpen] = useState(false)

  const fetchCounts = useCallback(async () => {
    setLoadingCounts(true)
    try {
      const [candidatesRes, votersRes] = await Promise.all([
        fetch(`/api/admin/elections/${electionId}/candidates`),
        fetch(`/api/admin/elections/${electionId}/voters`),
      ])

      const candidatesData = await candidatesRes.json()
      const votersData = await votersRes.json()

      setCandidateCount((candidatesData.candidates || []).length)
      setVoterCount(votersData?.stats?.total ?? (votersData.voters || []).length)
    } catch {
      setCandidateCount(null)
      setVoterCount(null)
    } finally {
      setLoadingCounts(false)
    }
  }, [electionId])

  useEffect(() => {
    fetchCounts()
  }, [fetchCounts])

  const canOpen = useMemo(() => {
    if (status !== 'draft') return false
    if (candidateCount === null || voterCount === null) return false
    return candidateCount > 0 && voterCount > 0
  }, [status, candidateCount, voterCount])

  const handleUpdateStatus = useCallback(async (nextStatus: 'open' | 'closed') => {
    setUpdating(true)
    try {
      const res = await fetch(`/api/admin/elections/${electionId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })

      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || '상태 변경에 실패했습니다')
        return
      }

      toast.success(nextStatus === 'open' ? '선거를 시작했습니다' : '선거를 마감했습니다')
      router.refresh()
      fetchCounts()
    } catch {
      toast.error('네트워크 오류가 발생했습니다')
    } finally {
      setUpdating(false)
    }
  }, [electionId, router, fetchCounts])

  if (status !== 'draft' && status !== 'open') {
    return null
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden sm:flex items-center gap-2">
        <Badge variant="outline">
          후보 {loadingCounts || candidateCount === null ? '-' : candidateCount}명
        </Badge>
        <Badge variant="outline">
          유권자 {loadingCounts || voterCount === null ? '-' : voterCount}명
        </Badge>
      </div>

      {status === 'draft' && (
        <>
          <Button
            onClick={() => setStartModalOpen(true)}
            disabled={updating || !canOpen}
          >
            {updating ? '처리 중...' : '선거 시작'}
          </Button>
          <ConfirmModal
            open={startModalOpen}
            onOpenChange={setStartModalOpen}
            title="선거 시작"
            description={
              canOpen
                ? '선거를 시작하면 유권자가 투표 링크로 접속해 투표할 수 있습니다. 시작하시겠습니까?'
                : '선거를 시작하려면 후보자와 유권자 명부가 최소 1명 이상 필요합니다.'
            }
            confirmText="시작"
            onConfirm={() => handleUpdateStatus('open')}
            confirmDisabled={!canOpen}
          />
        </>
      )}

      {status === 'open' && (
        <>
          <Button
            variant="outline"
            onClick={() => setCloseModalOpen(true)}
            disabled={updating}
          >
            {updating ? '처리 중...' : '투표 마감'}
          </Button>
          <ConfirmModal
            open={closeModalOpen}
            onOpenChange={setCloseModalOpen}
            title="투표 마감"
            description="투표를 마감하면 더 이상 유권자가 투표할 수 없습니다. 마감하시겠습니까?"
            confirmText="마감"
            variant="destructive"
            onConfirm={() => handleUpdateStatus('closed')}
          />
        </>
      )}
    </div>
  )
}
