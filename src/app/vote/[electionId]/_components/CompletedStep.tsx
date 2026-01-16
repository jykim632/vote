'use client'

import { CheckCircle2, Copy, Check } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface CompletedStepProps {
  receiptId: string
  submittedAt: string
}

export function CompletedStep({ receiptId, submittedAt }: CompletedStepProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptId)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // 복사 실패 시 무시
    }
  }

  const formattedDate = new Date(submittedAt).toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <div className="w-full max-w-sm space-y-8 text-center">
        {/* 성공 아이콘 */}
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
            <CheckCircle2 className="w-12 h-12 text-green-600 dark:text-green-500" />
          </div>
        </div>

        {/* 메시지 */}
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">투표가 완료되었습니다</h1>
        </div>

        {/* 접수번호 */}
        <div className="bg-muted/50 rounded-lg p-4 space-y-2">
          <p className="text-sm text-muted-foreground">접수번호</p>
          <div className="flex items-center justify-center gap-2">
            <code className="text-lg font-mono font-semibold">
              {receiptId}
            </code>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleCopy}
              className="h-8 w-8"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* 제출 시각 */}
        <p className="text-sm text-muted-foreground">
          {formattedDate}
        </p>

        {/* 안내 */}
        <div className="border-t pt-6 space-y-2">
          <p className="text-sm text-muted-foreground">
            투표해 주셔서 감사합니다.
          </p>
          <p className="text-sm text-muted-foreground">
            결과는 투표 종료 후 공개됩니다.
          </p>
        </div>

        {/* 창 닫기 버튼 */}
        <Button
          variant="outline"
          className="w-full h-12"
          onClick={() => window.close()}
        >
          창 닫기
        </Button>
      </div>
    </div>
  )
}
