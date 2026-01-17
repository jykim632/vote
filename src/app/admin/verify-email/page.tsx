'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Vote, Check, X, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token) {
      setStatus('error')
      setMessage('인증 토큰이 없습니다.')
      return
    }

    const verifyEmail = async () => {
      try {
        const res = await fetch(`/api/admin/verify-email?token=${token}`)
        const data = await res.json()

        if (res.ok) {
          setStatus('success')
          setMessage(data.message || '이메일 인증이 완료되었습니다.')
        } else {
          setStatus('error')
          setMessage(data.error || '인증에 실패했습니다.')
        }
      } catch {
        setStatus('error')
        setMessage('네트워크 오류가 발생했습니다.')
      }
    }

    verifyEmail()
  }, [token])

  return (
    <div className="flex min-h-screen">
      {/* 왼쪽 브랜딩 영역 */}
      <div className="hidden w-1/2 bg-primary lg:flex lg:flex-col lg:items-center lg:justify-center">
        <div className="text-center text-primary-foreground">
          <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-foreground/10">
            <Vote className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-bold">전자투표 시스템</h1>
          <p className="mt-2 text-primary-foreground/70">
            안전하고 투명한 온라인 투표
          </p>
        </div>
      </div>

      {/* 오른쪽 결과 영역 */}
      <div className="flex w-full items-center justify-center bg-muted/30 p-8 lg:w-1/2">
        <Card className="w-full max-w-md border-0 shadow-lg">
          <CardHeader className="space-y-1 pb-6 text-center">
            {status === 'loading' && (
              <>
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
                <CardTitle className="text-2xl font-bold">인증 처리 중</CardTitle>
                <CardDescription className="text-base">
                  잠시만 기다려주세요...
                </CardDescription>
              </>
            )}
            {status === 'success' && (
              <>
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                  <Check className="h-6 w-6 text-green-600" />
                </div>
                <CardTitle className="text-2xl font-bold">인증 완료</CardTitle>
                <CardDescription className="text-base">
                  {message}
                </CardDescription>
              </>
            )}
            {status === 'error' && (
              <>
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                  <X className="h-6 w-6 text-red-600" />
                </div>
                <CardTitle className="text-2xl font-bold">인증 실패</CardTitle>
                <CardDescription className="text-base text-destructive">
                  {message}
                </CardDescription>
              </>
            )}
          </CardHeader>
          {status !== 'loading' && (
            <CardContent>
              <Link href="/admin/login">
                <Button className="h-11 w-full">
                  로그인 페이지로 이동
                </Button>
              </Link>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 bg-primary lg:flex lg:flex-col lg:items-center lg:justify-center">
        <div className="text-center text-primary-foreground">
          <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-foreground/10">
            <Vote className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-bold">전자투표 시스템</h1>
          <p className="mt-2 text-primary-foreground/70">
            안전하고 투명한 온라인 투표
          </p>
        </div>
      </div>
      <div className="flex w-full items-center justify-center bg-muted/30 p-8 lg:w-1/2">
        <Card className="w-full max-w-md border-0 shadow-lg">
          <CardHeader className="space-y-1 pb-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
            <CardTitle className="text-2xl font-bold">로딩 중</CardTitle>
          </CardHeader>
        </Card>
      </div>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <VerifyEmailContent />
    </Suspense>
  )
}
