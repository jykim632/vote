'use client'

import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Candidate } from '@/schemas/candidate'

interface SelectionBarProps {
  selectedCandidates: Candidate[]
  maxSelect: number
  minSelect: number
  onRemove: (candidateId: string) => void
  onSubmit: () => void
}

export function SelectionBar({
  selectedCandidates,
  maxSelect,
  minSelect,
  onRemove,
  onSubmit,
}: SelectionBarProps) {
  const count = selectedCandidates.length
  const canSubmit = count >= minSelect && count <= maxSelect
  const isEmpty = count === 0

  return (
    <div
      className={cn(
        'fixed bottom-0 left-0 right-0 z-50',
        'bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80',
        'border-t shadow-lg',
        // safe-area 대응 (노치 등)
        'pb-[env(safe-area-inset-bottom)]',
      )}
    >
      {/* 선택된 후보 칩 */}
      {!isEmpty && (
        <div className="px-4 pt-3 pb-2 overflow-x-auto">
          <div className="flex gap-2 min-w-max">
            {selectedCandidates.map((candidate) => (
              <Badge
                key={candidate.id}
                variant="secondary"
                className="pl-3 pr-1 py-1.5 text-sm flex items-center gap-1 shrink-0"
              >
                <span className="max-w-[100px] truncate">{candidate.name}</span>
                <button
                  type="button"
                  onClick={() => onRemove(candidate.id)}
                  className="ml-1 p-0.5 rounded-full hover:bg-muted-foreground/20 transition-colors"
                  aria-label={`${candidate.name} 선택 해제`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* 카운터 & 제출 버튼 */}
      <div className="px-4 py-3 flex items-center justify-between gap-4">
        <div className="text-sm">
          <span className={cn(
            'font-semibold',
            count > 0 ? 'text-primary' : 'text-muted-foreground',
          )}>
            선택 {count}/{maxSelect}
          </span>
          {minSelect > 0 && (
            <span className="text-muted-foreground ml-1">
              (최소 {minSelect}명)
            </span>
          )}
        </div>

        <Button
          onClick={onSubmit}
          disabled={!canSubmit}
          className="h-11 px-6 text-base font-medium"
        >
          투표하기
        </Button>
      </div>
    </div>
  )
}
