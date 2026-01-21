import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Database, ElectionStatus } from '@/types/database'
import { CandidatesTab } from './candidates-tab'
import { VotersTab } from './voters-tab'
import { ProgressTab } from './progress-tab'
import { ElectionActions } from './election-actions'

type Election = Database['public']['Tables']['elections']['Row']

const STATUS_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  draft: { label: '작성 중', variant: 'secondary' },
  open: { label: '진행 중', variant: 'default' },
  closed: { label: '마감', variant: 'outline' },
  tallying: { label: '집계 중', variant: 'outline' },
  completed: { label: '완료', variant: 'secondary' },
}

interface PageProps {
  params: Promise<{ id: string }>
}

async function getElection(id: string): Promise<Election | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get('admin_token')?.value

  if (!token) return null

  const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/admin/elections/${id}`, {
    headers: {
      Cookie: `admin_token=${token}`,
    },
    cache: 'no-store',
  })

  if (!res.ok) return null

  const data = await res.json()
  return data.election
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '미정'
  return new Date(dateStr).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default async function ElectionDetailPage({ params }: PageProps) {
  const { id } = await params
  const election = await getElection(id)

  if (!election) {
    notFound()
  }

  const statusInfo = STATUS_LABELS[election.status] || STATUS_LABELS.draft

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" asChild>
            <Link href="/admin/elections">← 목록</Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold">{election.title}</h1>
              <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
            </div>
            {election.description && (
              <p className="text-muted-foreground mt-1">{election.description}</p>
            )}
          </div>
        </div>

        <ElectionActions electionId={id} status={election.status as ElectionStatus} />
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>선택 가능 수</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {election.min_select === election.max_select
                ? `${election.max_select}명`
                : `${election.min_select}~${election.max_select}명`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>시작 일시</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium">{formatDate(election.start_at)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>종료 일시</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium">{formatDate(election.end_at)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>생성일</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-medium">{formatDate(election.created_at)}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="candidates" className="space-y-4">
        <TabsList>
          <TabsTrigger value="candidates">후보자 관리</TabsTrigger>
          <TabsTrigger value="voters">유권자 관리</TabsTrigger>
          <TabsTrigger value="progress">진행상황</TabsTrigger>
        </TabsList>
        <TabsContent value="candidates">
          <CandidatesTab electionId={id} status={election.status} />
        </TabsContent>
        <TabsContent value="voters">
          <VotersTab electionId={id} status={election.status} />
        </TabsContent>
        <TabsContent value="progress">
          <ProgressTab electionId={id} status={election.status} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
