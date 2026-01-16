interface SendSmsResult {
  success: boolean
  error?: string
}

/**
 * SMS 발송 (개발용: 콘솔 출력)
 * 실제 배포 시 SMS 발송 API로 교체
 */
export async function sendSms(phone: string, message: string): Promise<SendSmsResult> {
  console.log('='.repeat(50))
  console.log('[SMS 발송]')
  console.log(`수신: ${phone}`)
  console.log(`내용:\n${message}`)
  console.log('='.repeat(50))

  // TODO: 실제 SMS 발송 API 연동
  // 예: NHN Cloud, Twilio, AWS SNS 등

  return { success: true }
}

/**
 * 투표 링크 메시지 포맷
 */
export function formatVoteLinkMessage(electionTitle: string, electionId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const link = `${baseUrl}/vote/${electionId}`
  return `[투표 안내]\n${electionTitle}\n\n투표 링크: ${link}`
}

/**
 * 투표 독려 메시지 포맷
 */
export function formatReminderMessage(electionTitle: string, electionId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const link = `${baseUrl}/vote/${electionId}`
  return `[투표 독려]\n${electionTitle}\n아직 투표하지 않으셨습니다.\n\n투표 링크: ${link}`
}
