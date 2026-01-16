'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form'
import { phoneInputSchema, type PhoneInput } from '@/schemas/vote'

interface PhoneInputStepProps {
  electionTitle: string
  onSubmit: (phone: string) => Promise<void>
}

export function PhoneInputStep({ electionTitle, onSubmit }: PhoneInputStepProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const form = useForm<PhoneInput>({
    resolver: zodResolver(phoneInputSchema),
    defaultValues: {
      phone: '',
    },
  })

  const handleSubmit = async (data: PhoneInput) => {
    setIsLoading(true)
    setError(null)

    try {
      await onSubmit(data.phone)
    } catch (err) {
      setError(err instanceof Error ? err.message : '인증번호 발송에 실패했습니다')
    } finally {
      setIsLoading(false)
    }
  }

  // 전화번호 자동 포맷팅 (010-1234-5678)
  const formatPhone = (value: string) => {
    const numbers = value.replace(/[^0-9]/g, '')
    if (numbers.length <= 3) return numbers
    if (numbers.length <= 7) return `${numbers.slice(0, 3)}-${numbers.slice(3)}`
    return `${numbers.slice(0, 3)}-${numbers.slice(3, 7)}-${numbers.slice(7, 11)}`
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4">
      <div className="w-full max-w-sm space-y-8">
        {/* 헤더 */}
        <div className="text-center space-y-2">
          <div className="text-4xl mb-4">📱</div>
          <h1 className="text-xl font-semibold">본인 인증</h1>
          <p className="text-sm text-muted-foreground">
            {electionTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            투표를 위해 등록된 전화번호로 인증이 필요합니다
          </p>
        </div>

        {/* 폼 */}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      {...field}
                      type="tel"
                      inputMode="numeric"
                      placeholder="010-1234-5678"
                      autoComplete="tel"
                      className="h-12 text-center text-lg"
                      onChange={(e) => {
                        field.onChange(formatPhone(e.target.value))
                      }}
                      disabled={isLoading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {error && (
              <p className="text-sm text-destructive text-center">{error}</p>
            )}

            <Button
              type="submit"
              className="w-full h-12 text-base"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  발송 중...
                </>
              ) : (
                '인증번호 받기'
              )}
            </Button>
          </form>
        </Form>

        {/* 안내 */}
        <div className="border-t pt-4">
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• 명부에 등록된 번호만 인증 가능합니다</li>
            <li>• 인증번호는 5분간 유효합니다</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
