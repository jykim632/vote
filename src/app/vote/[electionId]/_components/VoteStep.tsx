'use client'

import { useState, useMemo, useCallback } from 'react'
import { Search } from 'lucide-react'
import { toast } from 'sonner'

import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CandidateCard } from './CandidateCard'
import { SelectionBar } from './SelectionBar'
import { ConfirmModal } from './ConfirmModal'
import type { Candidate } from '@/schemas/candidate'
import type { Election } from '@/schemas/election'

type SortOption = 'order' | 'name'

interface VoteStepProps {
  election: Election
  candidates: Candidate[]
  onSubmit: (candidateIds: string[]) => Promise<void>
}

export function VoteStep({ election, candidates, onSubmit }: VoteStepProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('order')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showConfirmModal, setShowConfirmModal] = useState(false)

  const { max_select, min_select } = election

  // 선택된 후보 객체 배열
  const selectedCandidates = useMemo(() => {
    return candidates.filter((c) => selectedIds.has(c.id))
  }, [candidates, selectedIds])

  // 필터링 & 정렬된 후보 목록
  const filteredCandidates = useMemo(() => {
    let result = candidates

    // 검색 필터
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase()
      result = result.filter((c) =>
        c.name.toLowerCase().includes(query) ||
        c.description?.toLowerCase().includes(query)
      )
    }

    // 정렬
    if (sortBy === 'name') {
      result = [...result].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    } else {
      result = [...result].sort((a, b) => a.display_order - b.display_order)
    }

    return result
  }, [candidates, searchQuery, sortBy])

  // 후보 선택 토글
  const handleToggle = useCallback((candidateId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)

      if (next.has(candidateId)) {
        // 선택 해제
        next.delete(candidateId)
      } else {
        // 최대 선택 수 체크
        if (next.size >= max_select) {
          toast.error(`최대 ${max_select}명까지 선택 가능합니다`)
          return prev
        }
        next.add(candidateId)
      }

      return next
    })
  }, [max_select])

  // 선택 해제
  const handleRemove = useCallback((candidateId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.delete(candidateId)
      return next
    })
  }, [])

  // 투표 제출
  const handleSubmit = async () => {
    const candidateIds = Array.from(selectedIds)
    await onSubmit(candidateIds)
  }

  return (
    <div className="min-h-screen flex flex-col pb-[120px]">
      {/* 헤더 (sticky) */}
      <div className="sticky top-0 z-40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b">
        <div className="px-4 py-3">
          {/* 선거 제목 */}
          <h1 className="text-lg font-semibold">{election.title}</h1>
          <p className="text-sm text-muted-foreground">
            최대 {max_select}명 선택
            {min_select > 0 && ` (최소 ${min_select}명)`}
          </p>
        </div>

        {/* 검색 & 정렬 */}
        <div className="px-4 pb-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="후보 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-10"
            />
          </div>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
            <SelectTrigger className="w-[100px] h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="order">기호순</SelectItem>
              <SelectItem value="name">가나다순</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 후보 그리드 */}
      <div className="flex-1 px-4 py-4">
        {filteredCandidates.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            {searchQuery ? '검색 결과가 없습니다' : '등록된 후보가 없습니다'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredCandidates.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                isSelected={selectedIds.has(candidate.id)}
                onToggle={() => handleToggle(candidate.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 하단 선택 바 */}
      <SelectionBar
        selectedCandidates={selectedCandidates}
        maxSelect={max_select}
        minSelect={min_select}
        onRemove={handleRemove}
        onSubmit={() => setShowConfirmModal(true)}
      />

      {/* 확인 모달 */}
      <ConfirmModal
        open={showConfirmModal}
        onOpenChange={setShowConfirmModal}
        selectedCandidates={selectedCandidates}
        onConfirm={handleSubmit}
      />
    </div>
  )
}
