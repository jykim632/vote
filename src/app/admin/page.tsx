import Link from 'next/link'
import { Vote, Users, CheckCircle2, Clock, ArrowRight, Plus } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const stats = [
  {
    title: '진행 중인 선거',
    value: '0',
    description: '현재 투표 진행 중',
    icon: Clock,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
  },
  {
    title: '총 유권자',
    value: '0',
    description: '등록된 유권자 수',
    icon: Users,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-50',
  },
  {
    title: '완료된 선거',
    value: '0',
    description: '집계 완료',
    icon: CheckCircle2,
    color: 'text-violet-600',
    bgColor: 'bg-violet-50',
  },
]

export default function AdminDashboard() {
  return (
    <div className="space-y-8">
      {/* 환영 메시지 */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">환영합니다</h2>
          <p className="text-muted-foreground">
            전자투표 시스템 관리 대시보드입니다.
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/admin/elections/new">
            <Plus className="h-4 w-4" />
            새 선거 만들기
          </Link>
        </Button>
      </div>

      {/* 통계 카드 */}
      <div className="grid gap-6 md:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.title} className="relative overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.title}
              </CardTitle>
              <div className={`rounded-lg p-2 ${stat.bgColor}`}>
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stat.value}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {stat.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 빠른 액션 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">빠른 시작</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <Link
              href="/admin/elections/new"
              className="group flex items-center gap-4 rounded-lg border border-border/50 p-4 transition-all hover:border-primary/50 hover:bg-muted/50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Vote className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium">새 선거 만들기</p>
                <p className="text-sm text-muted-foreground">
                  새로운 투표를 생성합니다
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              href="/admin/elections"
              className="group flex items-center gap-4 rounded-lg border border-border/50 p-4 transition-all hover:border-primary/50 hover:bg-muted/50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10">
                <Users className="h-5 w-5 text-emerald-600" />
              </div>
              <div className="flex-1">
                <p className="font-medium">선거 관리</p>
                <p className="text-sm text-muted-foreground">
                  진행 중인 선거를 관리합니다
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
