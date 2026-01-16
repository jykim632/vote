'use client'

import { AlertTriangle, Clock, Ban } from 'lucide-react'

import { cn } from '@/lib/utils'

type ErrorType = 'already_voted' | 'not_in_period' | 'not_found' | 'general'

interface ErrorScreenProps {
  type: ErrorType
  title?: string
  message?: string
  votedAt?: string
  startAt?: string
  endAt?: string
}

export function ErrorScreen({
  type,
  title,
  message,
  votedAt,
  startAt,
  endAt,
}: ErrorScreenProps) {
  const config = {
    already_voted: {
      icon: Ban,
      iconColor: 'text-amber-600 dark:text-amber-500',
      bgColor: 'bg-amber-100 dark:bg-amber-900/30',
      defaultTitle: '이미 투표하셨습니다',
      defaultMessage: votedAt
        ? `${new Date(votedAt).toLocaleString('ko-KR')}에 투표가 완료되었습니다`
        : '이미 투표를 완료하셨습니다',
    },
    not_in_period: {
      icon: Clock,
      iconColor: 'text-blue-600 dark:text-blue-500',
      bgColor: 'bg-blue-100 dark:bg-blue-900/30',
      defaultTitle: '투표 기간이 아닙니다',
      defaultMessage: startAt && endAt
        ? `투표 기간: ${new Date(startAt).toLocaleString('ko-KR')} ~ ${new Date(endAt).toLocaleString('ko-KR')}`
        : '현재 투표가 진행 중이지 않습니다',
    },
    not_found: {
      icon: AlertTriangle,
      iconColor: 'text-destructive',
      bgColor: 'bg-destructive/10',
      defaultTitle: '선거를 찾을 수 없습니다',
      defaultMessage: '요청하신 선거가 존재하지 않거나 삭제되었습니다',
    },
    general: {
      icon: AlertTriangle,
      iconColor: 'text-destructive',
      bgColor: 'bg-destructive/10',
      defaultTitle: '오류가 발생했습니다',
      defaultMessage: '잠시 후 다시 시도해주세요',
    },
  }

  const { icon: Icon, iconColor, bgColor, defaultTitle, defaultMessage } = config[type]

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        {/* 아이콘 */}
        <div className="flex justify-center">
          <div className={cn('w-20 h-20 rounded-full flex items-center justify-center', bgColor)}>
            <Icon className={cn('w-10 h-10', iconColor)} />
          </div>
        </div>

        {/* 메시지 */}
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">{title || defaultTitle}</h1>
          <p className="text-sm text-muted-foreground">
            {message || defaultMessage}
          </p>
        </div>

        {/* 투표 기간 상세 (not_in_period 타입) */}
        {type === 'not_in_period' && startAt && endAt && (
          <div className="bg-muted/50 rounded-lg p-4 text-sm">
            <p className="text-muted-foreground mb-2">투표 기간</p>
            <p className="font-medium">
              {new Date(startAt).toLocaleString('ko-KR')}
            </p>
            <p className="text-muted-foreground">~</p>
            <p className="font-medium">
              {new Date(endAt).toLocaleString('ko-KR')}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
