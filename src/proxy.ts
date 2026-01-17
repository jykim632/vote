import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'fallback-secret-change-in-production'
)

const COOKIE_NAME = 'admin_token'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 인증 불필요 경로
  const publicPaths = ['/admin/login', '/admin/register', '/admin/verify-email']
  if (publicPaths.includes(pathname)) {
    const token = request.cookies.get(COOKIE_NAME)?.value
    if (token) {
      try {
        await jwtVerify(token, JWT_SECRET)
        // 이미 로그인된 상태면 대시보드로 리다이렉트
        return NextResponse.redirect(new URL('/admin', request.url))
      } catch {
        // 토큰 무효 - 로그인 페이지 유지
      }
    }
    return NextResponse.next()
  }

  // /admin/* 경로는 인증 필요
  if (pathname.startsWith('/admin')) {
    const token = request.cookies.get(COOKIE_NAME)?.value

    if (!token) {
      return NextResponse.redirect(new URL('/admin/login', request.url))
    }

    try {
      await jwtVerify(token, JWT_SECRET)
      return NextResponse.next()
    } catch {
      // 토큰 만료 또는 무효
      const response = NextResponse.redirect(new URL('/admin/login', request.url))
      response.cookies.delete(COOKIE_NAME)
      return response
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*'],
}
