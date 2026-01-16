'use client'

import { Check } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { Candidate } from '@/schemas/candidate'

interface CandidateCardProps {
  candidate: Candidate
  isSelected: boolean
  onToggle: () => void
  disabled?: boolean
}

export function CandidateCard({
  candidate,
  isSelected,
  onToggle,
  disabled = false,
}: CandidateCardProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        // 기본 스타일
        'relative flex flex-col items-center p-3 rounded-xl border-2 transition-all',
        'min-h-[160px] w-full',
        // 터치 타겟 최소 44px
        'touch-manipulation',
        // 비활성화
        disabled && 'opacity-50 cursor-not-allowed',
        // 선택 상태
        isSelected
          ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
          : 'border-border bg-card hover:border-primary/50 active:scale-[0.98]',
      )}
      aria-pressed={isSelected}
      aria-label={`${candidate.name} ${isSelected ? '선택됨' : '선택 안됨'}`}
    >
      {/* 선택 체크마크 (색맹 대응) */}
      {isSelected && (
        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary flex items-center justify-center">
          <Check className="w-4 h-4 text-primary-foreground" strokeWidth={3} />
        </div>
      )}

      {/* 사진 */}
      <div
        className={cn(
          'w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-muted flex items-center justify-center',
          'border-2',
          isSelected ? 'border-primary' : 'border-transparent',
        )}
      >
        {candidate.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={candidate.photo_url}
            alt={candidate.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-2xl text-muted-foreground">
            {candidate.name.slice(0, 1)}
          </span>
        )}
      </div>

      {/* 이름 */}
      <div className="mt-2 text-center">
        <p className={cn(
          'font-medium text-sm sm:text-base leading-tight',
          isSelected && 'text-primary',
        )}>
          {candidate.name}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          기호 {candidate.display_order}번
        </p>
      </div>

      {/* 선택 상태 텍스트 (색맹 대응 추가) */}
      <div
        className={cn(
          'mt-auto pt-2 text-xs font-medium',
          isSelected ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        {isSelected ? '✓ 선택됨' : '선택'}
      </div>
    </button>
  )
}
