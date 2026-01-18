import { TransactionalEmailsApi } from '@getbrevo/brevo'

interface SendEmailResult {
  success: boolean
  error?: string
}

/**
 * 이메일 발송
 * - 개발 환경: 콘솔 출력
 * - 프로덕션: Brevo로 실제 발송
 */
export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  html?: string
): Promise<SendEmailResult> {
  const isProduction = process.env.NODE_ENV === 'production'

  // 개발 환경: 콘솔 출력
  if (!isProduction) {
    console.log('='.repeat(50))
    console.log('[이메일 발송 - 개발모드]')
    console.log(`수신: ${to}`)
    console.log(`제목: ${subject}`)
    console.log(`내용:\n${body}`)
    console.log('='.repeat(50))
    return { success: true }
  }

  // 프로덕션: Brevo 발송
  const apiKey = process.env.BREVO_API_KEY
  const fromEmail = process.env.BREVO_FROM_EMAIL
  const fromName = process.env.BREVO_FROM_NAME || '전자투표 시스템'

  if (!apiKey) {
    console.error('[Email] BREVO_API_KEY가 설정되지 않음')
    return { success: false, error: 'BREVO_API_KEY not configured' }
  }

  if (!fromEmail) {
    console.error('[Email] BREVO_FROM_EMAIL이 설정되지 않음')
    return { success: false, error: 'BREVO_FROM_EMAIL not configured' }
  }

  try {
    const emailApi = new TransactionalEmailsApi()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(emailApi as any).authentications.apiKey.apiKey = apiKey

    await emailApi.sendTransacEmail({
      to: [{ email: to }],
      sender: { email: fromEmail, name: fromName },
      subject,
      textContent: body,
      htmlContent: html || body,
    })

    return { success: true }
  } catch (error) {
    console.error('[Email] Brevo 발송 실패:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

/**
 * 이메일 인증 메시지 포맷
 */
export function formatVerificationEmail(
  name: string,
  token: string
): { subject: string; body: string; html: string } {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const verifyLink = `${baseUrl}/admin/verify-email?token=${token}`

  const subject = '[전자투표] 이메일 인증을 완료해주세요'

  const body = `안녕하세요, ${name}님.

전자투표 시스템 회원가입을 환영합니다.

아래 링크를 클릭하여 이메일 인증을 완료해주세요:
${verifyLink}

이 링크는 24시간 동안 유효합니다.

감사합니다.
전자투표 시스템`

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 600px; border-collapse: collapse; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
          <tr>
            <td style="padding: 40px 40px 20px;">
              <h1 style="margin: 0 0 20px; font-size: 24px; font-weight: 600; color: #1a1a1a;">이메일 인증</h1>
              <p style="margin: 0 0 16px; font-size: 16px; line-height: 1.6; color: #333333;">
                안녕하세요, <strong>${name}</strong>님.
              </p>
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.6; color: #333333;">
                전자투표 시스템 회원가입을 환영합니다.<br>
                아래 버튼을 클릭하여 이메일 인증을 완료해주세요.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 0 40px 30px;">
              <a href="${verifyLink}"
                 style="display: inline-block; padding: 14px 32px; font-size: 16px; font-weight: 600; color: #ffffff; background-color: #2563eb; text-decoration: none; border-radius: 6px;">
                이메일 인증하기
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 0 40px 30px;">
              <p style="margin: 0 0 8px; font-size: 14px; color: #666666;">
                버튼이 작동하지 않으면 아래 링크를 복사해서 브라우저에 붙여넣으세요:
              </p>
              <p style="margin: 0; font-size: 14px; color: #2563eb; word-break: break-all;">
                ${verifyLink}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 40px; background-color: #f9fafb; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 13px; color: #888888;">
                이 링크는 24시간 동안 유효합니다.<br>
                본인이 요청하지 않은 이메일이라면 무시해주세요.
              </p>
            </td>
          </tr>
        </table>
        <p style="margin: 24px 0 0; font-size: 13px; color: #888888;">
          전자투표 시스템
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, body, html }
}
