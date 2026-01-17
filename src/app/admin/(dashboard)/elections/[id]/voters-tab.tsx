'use client'

import { useState, useEffect } from 'react'
import { toast } from 'sonner'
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
import { ConfirmModal } from '@/components/ui/confirm-modal'
import type { ElectionStatus } from '@/types/database'

interface SmsLog {
  id: string
  created_at: string
  status: 'sent' | 'failed'
}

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
  lastSmsLog?: SmsLog | null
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
  const [sendingIds, setSendingIds] = useState<Set<string>>(new Set())
  const [sendingAll, setSendingAll] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Modal states
  const [sendAllModalOpen, setSendAllModalOpen] = useState(false)
  const [deleteAllModalOpen, setDeleteAllModalOpen] = useState(false)
  const [sendSingleModal, setSendSingleModal] = useState<{ open: boolean; id: string; name: string }>({
    open: false,
    id: '',
    name: '',
  })

  const isDraft = status === 'draft'
  const isOpen = status === 'open'
  const notVotedCount = voters.filter(v => !v.voted_at).length
  const voteLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/vote/${electionId}`

  const fetchVoters = async () => {
    try {
      // 유권자 목록과 SMS 이력 동시 조회
      const [votersRes, logsRes] = await Promise.all([
        fetch(`/api/admin/elections/${electionId}/voters`),
        fetch(`/api/admin/elections/${electionId}/send-link`),
      ])

      const votersData = await votersRes.json()
      const logsData = await logsRes.json()

      // SMS 이력을 voter_registration_id별로 그룹화 (최신순)
      const logsByRegistration: Record<string, SmsLog> = {}
      if (logsData.logs) {
        for (const log of logsData.logs) {
          if (!logsByRegistration[log.voter_registration_id]) {
            logsByRegistration[log.voter_registration_id] = log
          }
        }
      }

      // 유권자 목록에 최근 발송 이력 추가
      const votersWithLogs = (votersData.voters || []).map((v: VoterRegistration) => ({
        ...v,
        lastSmsLog: logsByRegistration[v.id] || null,
      }))

      setVoters(votersWithLogs)
      setStats(votersData.stats || { total: 0, voted: 0, turnoutRate: 0 })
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

  // 개별 발송 확인 모달 열기
  const openSendSingleModal = (registrationId: string, voterName: string) => {
    setSendSingleModal({ open: true, id: registrationId, name: voterName })
  }

  // 개별 발송 실행
  const handleSendLink = async () => {
    const registrationId = sendSingleModal.id
    setSendingIds(prev => new Set(prev).add(registrationId))
    setSendSingleModal({ open: false, id: '', name: '' })

    try {
      const res = await fetch(`/api/admin/elections/${electionId}/send-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voter_ids: [registrationId] }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || '발송 실패')
        return
      }

      if (data.sent > 0) {
        toast.success('투표 링크를 발송했습니다')
        fetchVoters()
      } else {
        toast.error('발송에 실패했습니다')
      }
    } catch {
      toast.error('네트워크 오류가 발생했습니다')
    } finally {
      setSendingIds(prev => {
        const next = new Set(prev)
        next.delete(registrationId)
        return next
      })
    }
  }

  // 미투표자 일괄 발송 실행
  const handleSendAllNotVoted = async () => {
    setSendAllModalOpen(false)
    setSendingAll(true)

    try {
      const res = await fetch(`/api/admin/elections/${electionId}/send-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ send_to: 'not_voted' }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || '발송 실패')
        return
      }

      if (data.failed > 0) {
        toast.warning(`발송 완료: 성공 ${data.sent}건, 실패 ${data.failed}건`)
      } else {
        toast.success(`${data.sent}명에게 투표 링크를 발송했습니다`)
      }
      fetchVoters()
    } catch {
      toast.error('네트워크 오류가 발생했습니다')
    } finally {
      setSendingAll(false)
    }
  }

  // 전체 삭제 실행
  const handleDeleteAll = async () => {
    setDeleteAllModalOpen(false)
    setDeleting(true)

    try {
      const res = await fetch(`/api/admin/elections/${electionId}/voters`, {
        method: 'DELETE',
      })

      if (!res.ok) {
        const data = await res.json()
        toast.error(data.error || '삭제에 실패했습니다')
        return
      }

      toast.success('모든 유권자를 삭제했습니다')
      fetchVoters()
    } catch {
      toast.error('네트워크 오류가 발생했습니다')
    } finally {
      setDeleting(false)
    }
  }

  const maskPhone = (phone: string) => {
    if (phone.length < 8) return phone
    return phone.slice(0, 3) + '****' + phone.slice(-4)
  }

  const formatDateTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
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
          <div className="flex gap-2">
            {isOpen && voters.length > 0 && (
              <Button
                variant="outline"
                onClick={() => notVotedCount > 0 && setSendAllModalOpen(true)}
                disabled={sendingAll || notVotedCount === 0}
              >
                {sendingAll ? '발송 중...' : `미투표자 일괄 발송 (${notVotedCount}명)`}
              </Button>
            )}
            {isDraft && voters.length > 0 && (
              <Button
                variant="destructive"
                onClick={() => setDeleteAllModalOpen(true)}
                disabled={deleting}
              >
                {deleting ? '삭제 중...' : '전체 삭제'}
              </Button>
            )}
            {isDraft && (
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
            )}
          </div>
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
                {isOpen && <TableHead>발송</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {voters.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isOpen ? 5 : 4} className="text-center text-muted-foreground py-8">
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
                    {isOpen && (
                      <TableCell>
                        {registration.voted_at ? (
                          <span className="text-muted-foreground text-sm">-</span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openSendSingleModal(registration.id, registration.voter?.name || '')}
                              disabled={sendingIds.has(registration.id)}
                            >
                              {sendingIds.has(registration.id) ? '발송중...' : '발송'}
                            </Button>
                            {registration.lastSmsLog && (
                              <span className="text-xs text-muted-foreground">
                                {formatDateTime(registration.lastSmsLog.created_at)}
                              </span>
                            )}
                          </div>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* 개별 발송 확인 모달 */}
      <ConfirmModal
        open={sendSingleModal.open}
        onOpenChange={(open) => setSendSingleModal({ ...sendSingleModal, open })}
        title="투표 링크 발송"
        description={`${sendSingleModal.name || '선택한 유권자'}에게 투표 링크를 발송하시겠습니까?`}
        confirmText="발송"
        onConfirm={handleSendLink}
      >
        <div className="rounded-md bg-muted p-3 text-sm">
          <p className="text-muted-foreground mb-1">발송될 링크:</p>
          <code className="text-xs break-all">{voteLink}</code>
        </div>
      </ConfirmModal>

      {/* 미투표자 일괄 발송 확인 모달 */}
      <ConfirmModal
        open={sendAllModalOpen}
        onOpenChange={setSendAllModalOpen}
        title="미투표자 일괄 발송"
        description={`미투표자 ${notVotedCount}명에게 투표 링크를 발송하시겠습니까?`}
        confirmText="발송"
        onConfirm={handleSendAllNotVoted}
      >
        <div className="rounded-md bg-muted p-3 text-sm">
          <p className="text-muted-foreground mb-1">발송될 링크:</p>
          <code className="text-xs break-all">{voteLink}</code>
        </div>
      </ConfirmModal>

      {/* 전체 삭제 확인 모달 */}
      <ConfirmModal
        open={deleteAllModalOpen}
        onOpenChange={setDeleteAllModalOpen}
        title="유권자 전체 삭제"
        description="모든 유권자를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다."
        confirmText="삭제"
        variant="destructive"
        onConfirm={handleDeleteAll}
      />
    </Card>
  )
}
