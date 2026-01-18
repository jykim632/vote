import 'dotenv/config'
import { TransactionalEmailsApi } from '@getbrevo/brevo'

const apiKey = process.env.BREVO_API_KEY
const fromEmail = process.env.BREVO_FROM_EMAIL
const fromName = process.env.BREVO_FROM_NAME || 'Vote Box'

// 테스트 수신자 이메일 (여기에 본인 이메일 입력)
const testEmail = process.argv[2]

if (!testEmail) {
  console.error('Usage: npx tsx scripts/test-email.ts <your-email>')
  process.exit(1)
}

if (!apiKey || !fromEmail) {
  console.error('BREVO_API_KEY와 BREVO_FROM_EMAIL 환경변수가 필요합니다')
  process.exit(1)
}

async function main() {
  console.log('Brevo 이메일 발송 테스트')
  console.log('========================')
  console.log(`From: ${fromName} <${fromEmail}>`)
  console.log(`To: ${testEmail}`)
  console.log('')

  const emailApi = new TransactionalEmailsApi()
  ;(emailApi as any).authentications.apiKey.apiKey = apiKey

  try {
    const result = await emailApi.sendTransacEmail({
      to: [{ email: testEmail }],
      sender: { email: fromEmail, name: fromName },
      subject: '[Vote Box] 이메일 발송 테스트',
      textContent: '이 메일은 Brevo 이메일 발송 테스트입니다.',
      htmlContent: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h1 style="color: #2563eb;">Vote Box</h1>
          <p>이메일 발송 테스트가 성공했습니다!</p>
          <p style="color: #666;">발송 시간: ${new Date().toLocaleString('ko-KR')}</p>
        </div>
      `,
    })

    console.log('발송 성공!')
    console.log('Message ID:', result.body.messageId)
  } catch (error: any) {
    console.error('발송 실패:', error.body || error.message || error)
  }
}

main()
