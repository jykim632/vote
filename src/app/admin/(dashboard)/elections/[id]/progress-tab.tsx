'use client'

import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import type { ElectionStatus } from '@/types/database'

interface VoterRegistration {
  id: string
  verified_at: string | null
  voted_at: string | null
  created_at: string
  voter: {
    id: string
    name: string
    phone: string
  } | null
}

interface ProgressTabProps {
  electionId: string
  status: ElectionStatus
}

export function ProgressTab({ electionId, status }: ProgressTabProps) {
  const [voters, setVoters] = useState<VoterRegistration[]>([])
  const [stats, setStats] = useState({ total: 0, voted: 0, turnoutRate: 0 })
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const fetchVoters = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/elections/${electionId}/voters`)
      const data = await res.json()
      setVoters(data.voters || [])
      setStats(data.stats || { total: 0, voted: 0, turnoutRate: 0 })
      setLastUpdated(new Date())
    } catch {
      console.error('Failed to fetch voters')
    } finally {
      setLoading(false)
    }
  }, [electionId])

  useEffect(() => {
    fetchVoters()
  }, [fetchVoters])

  // open 상태일 때 30초마다 자동 새로고침
  useEffect(() => {
    if (status !== 'open') return

    const interval = setInterval(() => {
      fetchVoters()
    }, 30000)

    return () => clearInterval(interval)
  }, [status, fetchVoters])

  const maskName = (name: string) => {
    if (name.length <= 1) return name
    if (name.length === 2) return name[0] + '*'
    return name[0] + '*'.repeat(name.length - 2) + name[name.length - 1]
  }

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  const formatLastUpdated = () => {
    if (!lastUpdated) return ''
    return lastUpdated.toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  // draft 상태일 때 안내 메시지
  if (status === 'draft') {
    return (
      <Card>
        <CardContent className="py-16 text-center">
          <p className="text-muted-foreground text-lg">
            선거가 아직 시작되지 않았습니다.
          </p>
          <p className="text-muted-foreground text-sm mt-2">
            선거가 시작되면 실시간 투표 현황을 확인할 수 있습니다.
          </p>
        </CardContent>
      </Card>
    )
  }

  const notVoted = stats.total - stats.voted
  const isLive = status === 'open'

  // 최근 투표자 10명 (voted_at 기준 내림차순)
  const recentVoters = voters
    .filter((v) => v.voted_at !== null)
    .sort((a, b) => new Date(b.voted_at!).getTime() - new Date(a.voted_at!).getTime())
    .slice(0, 10)

  return (
    <div className="space-y-6">
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div>
          {isLive && (
            <Badge variant="default" className="mb-2">
              🔴 실시간
            </Badge>
          )}
          {lastUpdated && (
            <p className="text-sm text-muted-foreground">
              마지막 업데이트: {formatLastUpdated()}
              {isLive && ' (30초마다 자동 갱신)'}
            </p>
          )}
        </div>
        <Button variant="outline" onClick={fetchVoters} disabled={loading}>
          {loading ? '로딩 중...' : '새로고침'}
        </Button>
      </div>

      {/* 통계 카드 */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>총 유권자</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats.total}명</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>투표 완료</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-600">{stats.voted}명</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>미투표</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-muted-foreground">{notVoted}명</p>
          </CardContent>
        </Card>
        <Card className="bg-primary/5">
          <CardHeader className="pb-2">
            <CardDescription>투표율</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{stats.turnoutRate}%</p>
          </CardContent>
        </Card>
      </div>

      {/* 최근 투표자 목록 */}
      <Card>
        <CardHeader>
          <CardTitle>최근 투표 현황</CardTitle>
          <CardDescription>
            최근 투표한 유권자 목록 (최대 10명)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground py-8">로딩 중...</p>
          ) : recentVoters.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              아직 투표한 유권자가 없습니다.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>시간</TableHead>
                  <TableHead>이름</TableHead>
                  <TableHead>상태</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentVoters.map((registration) => (
                  <TableRow key={registration.id}>
                    <TableCell className="text-muted-foreground">
                      {registration.voted_at ? formatTime(registration.voted_at) : '-'}
                    </TableCell>
                    <TableCell className="font-medium">
                      {registration.voter ? maskName(registration.voter.name) : '-'}
                    </TableCell>
                    <TableCell>
                      <Badge>투표 완료</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
