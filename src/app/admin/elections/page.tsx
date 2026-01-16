import Link from 'next/link'
import { cookies } from 'next/headers'
import { Plus, Vote, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import type { Database } from '@/types/database'

type Election = Database['public']['Tables']['elections']['Row']

const STATUS_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  draft: { label: '작성 중', variant: 'secondary' },
  open: { label: '진행 중', variant: 'default' },
  closed: { label: '마감', variant: 'outline' },
  tallying: { label: '집계 중', variant: 'outline' },
  completed: { label: '완료', variant: 'secondary' },
}

async function getElections(): Promise<Election[]> {
  const cookieStore = await cookies()
  const token = cookieStore.get('admin_token')?.value

  if (!token) return []

  const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/admin/elections`, {
    headers: {
      Cookie: `admin_token=${token}`,
    },
    cache: 'no-store',
  })

  if (!res.ok) return []

  const data = await res.json()
  return data.elections || []
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default async function ElectionsPage() {
  const elections = await getElections()

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">선거 목록</h2>
          <p className="text-muted-foreground">
            생성된 모든 선거를 관리합니다
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/admin/elections/new">
            <Plus className="h-4 w-4" />
            새 선거 만들기
          </Link>
        </Button>
      </div>

      {elections.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="mb-4 rounded-full bg-muted p-4">
              <Vote className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="mb-2 text-lg font-medium">선거가 없습니다</h3>
            <p className="mb-6 text-center text-sm text-muted-foreground">
              첫 번째 선거를 만들어 투표를 시작하세요
            </p>
            <Button asChild>
              <Link href="/admin/elections/new">새 선거 만들기</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-6">제목</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead>선택 가능</TableHead>
                  <TableHead>시작일</TableHead>
                  <TableHead>종료일</TableHead>
                  <TableHead className="w-[100px] pr-6">작업</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {elections.map((election) => {
                  const statusInfo = STATUS_LABELS[election.status] || STATUS_LABELS.draft
                  return (
                    <TableRow key={election.id} className="group">
                      <TableCell className="pl-6">
                        <Link
                          href={`/admin/elections/${election.id}`}
                          className="font-medium hover:text-primary"
                        >
                          {election.title}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusInfo.variant}>
                          {statusInfo.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {election.min_select === election.max_select
                          ? `${election.max_select}명`
                          : `${election.min_select}~${election.max_select}명`}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(election.start_at)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(election.end_at)}
                      </TableCell>
                      <TableCell className="pr-6">
                        <Button
                          variant="ghost"
                          size="sm"
                          asChild
                          className="gap-1.5 opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <Link href={`/admin/elections/${election.id}`}>
                            관리
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
