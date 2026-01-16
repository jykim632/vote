'use client'

import { useState } from 'react'
import { Loader2, AlertTriangle } from 'lucide-react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { Candidate } from '@/schemas/candidate'

interface ConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCandidates: Candidate[]
  onConfirm: () => Promise<void>
}

export function ConfirmModal({
  open,
  onOpenChange,
  selectedCandidates,
  onConfirm,
}: ConfirmModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleConfirm = async () => {
    setIsSubmitting(true)
    setError(null)

    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof Error ? err.message : '투표 제출에 실패했습니다')
      setIsSubmitting(false)
    }
  }

  const handleCancel = () => {
    if (!isSubmitting) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleCancel}>
      <DialogContent
        showCloseButton={!isSubmitting}
        className="max-w-[calc(100%-2rem)] sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className="text-center">투표 확인</DialogTitle>
          <DialogDescription className="text-center">
            다음 {selectedCandidates.length}명에게 투표합니다
          </DialogDescription>
        </DialogHeader>

        {/* 선택된 후보 목록 */}
        <div className="my-4 bg-muted/50 rounded-lg p-4">
          <ol className="space-y-2">
            {selectedCandidates.map((candidate, index) => (
              <li key={candidate.id} className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs flex items-center justify-center font-medium">
                  {index + 1}
                </span>
                <span className="font-medium">{candidate.name}</span>
                <span className="text-sm text-muted-foreground">
                  (기호 {candidate.display_order}번)
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* 경고 문구 */}
        <div className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-500">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>제출 후에는 수정할 수 없습니다</span>
        </div>

        {/* 에러 메시지 */}
        {error && (
          <div className="text-sm text-destructive text-center">
            {error}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
            className="flex-1 sm:flex-none"
          >
            취소
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="flex-1 sm:flex-none"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                투표 제출 중...
              </>
            ) : (
              '투표하기'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
