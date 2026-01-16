'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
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

interface VotersTabProps {
  electionId: string
  status: ElectionStatus
}

export function VotersTab({ electionId, status }: VotersTabProps) {
  const [voters, setVoters] = useState<VoterRegistration[]>([])
  const [stats, setStats] = useState({ total: 0, voted: 0, turnoutRate: 0 })
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [csvData, setCsvData] = useState('')

  const isDraft = status === 'draft'

  const fetchVoters = async () => {
    try {
      const res = await fetch(`/api/admin/elections/${electionId}/voters`)
      const data = await res.json()
      setVoters(data.voters || [])
      setStats(data.stats || { total: 0, voted: 0, turnoutRate: 0 })
    } catch {
      console.error('Failed to fetch voters')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchVoters()
  }, [electionId])

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setUploading(true)

    try {
      const res = await fetch(`/api/admin/elections/${electionId}/voters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvData }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || '명부 업로드에 실패했습니다')
        return
      }

      setSuccess(`${data.stats.created}명 추가됨, ${data.stats.skipped}명 중복`)
      setCsvData('')
      fetchVoters()
    } catch {
      setError('네트워크 오류가 발생했습니다')
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteAll = async () => {
    if (!confirm('모든 유권자를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) return

    try {
      const res = await fetch(`/api/admin/elections/${electionId}/voters`, {
        method: 'DELETE',
      })

      if (!res.ok) {
        const data = await res.json()
        alert(data.error || '삭제에 실패했습니다')
        return
      }

      fetchVoters()
    } catch {
      alert('네트워크 오류가 발생했습니다')
    }
  }

  const maskPhone = (phone: string) => {
    if (phone.length < 8) return phone
    return phone.slice(0, 3) + '****' + phone.slice(-4)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>유권자 명부</CardTitle>
            <CardDescription>
              총 {stats.total}명 | 투표 완료 {stats.voted}명 | 투표율 {stats.turnoutRate}%
            </CardDescription>
          </div>
          {isDraft && (
            <div className="flex gap-2">
              {voters.length > 0 && (
                <Button variant="destructive" onClick={handleDeleteAll}>
                  전체 삭제
                </Button>
              )}
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>명부 업로드</Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>명부 업로드</DialogTitle>
                    <DialogDescription>
                      CSV 형식으로 유권자 명부를 업로드합니다. 첫 줄은 헤더(name, phone)여야 합니다.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleUpload} className="space-y-4">
                    {error && (
                      <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    )}
                    {success && (
                      <Alert>
                        <AlertDescription>{success}</AlertDescription>
                      </Alert>
                    )}
                    <div className="space-y-2">
                      <Label htmlFor="csv">CSV 데이터</Label>
                      <textarea
                        id="csv"
                        className="w-full min-h-[200px] px-3 py-2 border rounded-md bg-background font-mono text-sm"
                        value={csvData}
                        onChange={(e) => setCsvData(e.target.value)}
                        placeholder={`name,phone\n홍길동,01012345678\n김영희,01023456789`}
                        required
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                        취소
                      </Button>
                      <Button type="submit" disabled={uploading}>
                        {uploading ? '업로드 중...' : '업로드'}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-center text-muted-foreground py-8">로딩 중...</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>이름</TableHead>
                <TableHead>전화번호</TableHead>
                <TableHead>인증</TableHead>
                <TableHead>투표</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {voters.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    등록된 유권자가 없습니다.
                  </TableCell>
                </TableRow>
              ) : (
                voters.map((registration) => (
                  <TableRow key={registration.id}>
                    <TableCell className="font-medium">
                      {registration.voter?.name || '-'}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {registration.voter ? maskPhone(registration.voter.phone) : '-'}
                    </TableCell>
                    <TableCell>
                      {registration.verified_at ? (
                        <Badge variant="outline">인증됨</Badge>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {registration.voted_at ? (
                        <Badge>투표 완료</Badge>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
