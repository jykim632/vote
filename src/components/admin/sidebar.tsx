'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Vote, Settings, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  {
    label: '대시보드',
    href: '/admin',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: '선거 관리',
    href: '/admin/elections',
    icon: Vote,
    exact: false,
  },
]

export function AdminSidebar() {
  const pathname = usePathname()

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href
    return pathname.startsWith(href)
  }

  return (
    <aside className="fixed left-0 top-0 z-40 h-screen w-64 border-r border-border/40 bg-background">
      {/* 로고 */}
      <div className="flex h-16 items-center gap-2 border-b border-border/40 px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
          <Vote className="h-4 w-4 text-primary-foreground" />
        </div>
        <span className="text-lg font-semibold tracking-tight">전자투표</span>
      </div>

      {/* 네비게이션 */}
      <nav className="flex flex-col gap-1 p-4">
        <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          메뉴
        </p>
        {navItems.map((item) => {
          const active = isActive(item.href, item.exact)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <item.icon className={cn(
                'h-4 w-4 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
              )} />
              <span className="flex-1">{item.label}</span>
              {active && (
                <ChevronRight className="h-4 w-4 text-primary" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* 하단 영역 */}
      <div className="absolute bottom-0 left-0 right-0 border-t border-border/40 p-4">
        <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
            <Settings className="h-4 w-4 text-primary" />
          </div>
          <div className="flex-1 text-xs">
            <p className="font-medium">관리자 모드</p>
            <p className="text-muted-foreground">v0.1.0</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
