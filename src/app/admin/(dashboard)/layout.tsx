import type { Metadata } from 'next'
import Script from 'next/script'
import { AdminSidebar } from '@/components/admin/sidebar'
import { AdminHeader } from '@/components/admin/header'

export const metadata: Metadata = {
  title: '관리자 - 전자투표 시스템',
  description: '전자투표 시스템 관리자 대시보드',
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-muted/30">
      <AdminSidebar />
      <main className="pl-64">
        <AdminHeader />
        <div className="p-8">
          {children}
        </div>
      </main>
      <Script
        src="https://web.sori.life/api/v1/widget"
        data-project-id="cmkv9l3puNCXXgkL4viM"
        strategy="lazyOnload"
      />
    </div>
  )
}
