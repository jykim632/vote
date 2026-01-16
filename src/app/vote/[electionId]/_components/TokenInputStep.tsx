'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface TokenInputStepProps {
  phone: string
  onSubmit: (token: string) => Promise<void>
  onResend: () => Promise<void>
  onBack: () => void
}

const TOKEN_LENGTH = 6
const RESEND_COOLDOWN = 60 // 초

export function TokenInputStep({
  phone,
  onSubmit,
  onResend,
  onBack,
}: TokenInputStepProps) {
  const [digits, setDigits] = useState<string[]>(Array(TOKEN_LENGTH).fill(''))
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  // 마스킹된 전화번호 (010-****-5678)
  const maskedPhone = phone.replace(/(\d{3})-?(\d{3,4})-?(\d{4})/, '$1-****-$3')

  // 쿨다운 타이머
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [cooldown])

  // 첫 렌더링 시 첫 번째 입력에 포커스
  useEffect(() => {
    inputRefs.current[0]?.focus()
  }, [])

  // 토큰 제출
  const submitToken = useCallback(async (token: string) => {
    if (token.length !== TOKEN_LENGTH) return

    setIsLoading(true)
    setError(null)

    try {
      await onSubmit(token)
    } catch (err) {
      setError(err instanceof Error ? err.message : '인증에 실패했습니다')
      setDigits(Array(TOKEN_LENGTH).fill(''))
      inputRefs.current[0]?.focus()
    } finally {
      setIsLoading(false)
    }
  }, [onSubmit])

  // 입력 처리
  const handleInput = (index: number, value: string) => {
    // 숫자만 허용
    const digit = value.replace(/[^0-9]/g, '').slice(-1)

    const newDigits = [...digits]
    newDigits[index] = digit
    setDigits(newDigits)

    // 다음 입력으로 이동
    if (digit && index < TOKEN_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }

    // 모든 자리 입력 완료 시 자동 제출
    const token = newDigits.join('')
    if (token.length === TOKEN_LENGTH && !token.includes('')) {
      submitToken(token)
    }
  }

  // 키 입력 처리 (백스페이스)
  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // 붙여넣기 처리
  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, TOKEN_LENGTH)

    if (pasted.length === TOKEN_LENGTH) {
      const newDigits = pasted.split('')
      setDigits(newDigits)
      submitToken(pasted)
    }
  }

  // 재발송
  const handleResend = async () => {
    if (cooldown > 0) return

    setIsResending(true)
    setError(null)

    try {
      await onResend()
      setCooldown(RESEND_COOLDOWN)
    } catch (err) {
      setError(err instanceof Error ? err.message : '재발송에 실패했습니다')
    } finally {
      setIsResending(false)
    }
  }

  // 수동 제출
  const handleSubmit = () => {
    const token = digits.join('')
    if (token.length === TOKEN_LENGTH) {
      submitToken(token)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <div className="w-full max-w-sm space-y-8">
        {/* 헤더 */}
        <div className="text-center space-y-2">
          <div className="text-4xl mb-4">✉️</div>
          <h1 className="text-xl font-semibold">인증번호 입력</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium">{maskedPhone}</span> 으로
          </p>
          <p className="text-sm text-muted-foreground">
            인증번호를 발송했습니다
          </p>
        </div>

        {/* 6자리 입력 */}
        <div className="space-y-4">
          <div
            className="flex justify-center gap-2"
            onPaste={handlePaste}
          >
            {digits.map((digit, index) => (
              <Input
                key={index}
                ref={(el) => { inputRefs.current[index] = el }}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={1}
                value={digit}
                onChange={(e) => handleInput(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="w-11 h-14 text-center text-xl font-semibold"
                disabled={isLoading}
              />
            ))}
          </div>

          {error && (
            <p className="text-sm text-destructive text-center">{error}</p>
          )}

          <Button
            onClick={handleSubmit}
            className="w-full h-12 text-base"
            disabled={isLoading || digits.join('').length !== TOKEN_LENGTH}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                확인 중...
              </>
            ) : (
              '확인'
            )}
          </Button>
        </div>

        {/* 재발송 & 번호 변경 */}
        <div className="space-y-3 text-center">
          <p className="text-sm text-muted-foreground">
            인증번호가 오지 않나요?
          </p>
          <Button
            variant="outline"
            onClick={handleResend}
            disabled={cooldown > 0 || isResending}
            className="h-10"
          >
            {isResending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                발송 중...
              </>
            ) : cooldown > 0 ? (
              `재발송 (${cooldown}초)`
            ) : (
              '재발송'
            )}
          </Button>

          <div>
            <Button
              variant="link"
              onClick={onBack}
              className="text-sm h-auto p-0"
            >
              번호 다시 입력하기
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
