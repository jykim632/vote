interface SendEmailResult {
  success: boolean
  error?: string
}

/**
 * 이메일 발송 (개발용: 콘솔 출력)
 * 실제 배포 시 이메일 발송 API로 교체 (Resend, Nodemailer, AWS SES 등)
 */
export async function sendEmail(
  to: string,
  subject: string,
  body: string
): Promise<SendEmailResult> {
  console.log('='.repeat(50))
  console.log('[이메일 발송]')
  console.log(`수신: ${to}`)
  console.log(`제목: ${subject}`)
  console.log(`내용:\n${body}`)
  console.log('='.repeat(50))

  // TODO: 실제 이메일 발송 API 연동
  // 예: Resend, Nodemailer, AWS SES, SendGrid 등

  return { success: true }
}

/**
 * 이메일 인증 메시지 포맷
 */
export function formatVerificationEmail(name: string, token: string): { subject: string; body: string } {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const verifyLink = `${baseUrl}/admin/verify-email?token=${token}`

  return {
    subject: '[전자투표] 이메일 인증을 완료해주세요',
    body: `안녕하세요, ${name}님.

전자투표 시스템 회원가입을 환영합니다.

아래 링크를 클릭하여 이메일 인증을 완료해주세요:
${verifyLink}

이 링크는 24시간 동안 유효합니다.

감사합니다.
전자투표 시스템`,
  }
}
