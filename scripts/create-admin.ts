import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import bcrypt from 'bcryptjs'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('환경변수를 설정해주세요: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function createAdmin() {
  const email = process.argv[2]
  const password = process.argv[3]
  const name = process.argv[4] || 'Admin'

  if (!email || !password) {
    console.log('사용법: pnpm tsx scripts/create-admin.ts <email> <password> [name]')
    console.log('예시: pnpm tsx scripts/create-admin.ts admin@example.com mypassword123 "관리자"')
    process.exit(1)
  }

  if (password.length < 8) {
    console.error('비밀번호는 8자 이상이어야 합니다')
    process.exit(1)
  }

  const passwordHash = await bcrypt.hash(password, 10)

  const { data, error } = await supabase
    .from('admins')
    .insert({
      email,
      password_hash: passwordHash,
      name,
      role: 'super_admin',
    })
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      console.error('이미 존재하는 이메일입니다:', email)
    } else {
      console.error('관리자 생성 실패:', error.message)
    }
    process.exit(1)
  }

  console.log('관리자 계정 생성 완료!')
  console.log('- ID:', data.id)
  console.log('- Email:', data.email)
  console.log('- Name:', data.name)
  console.log('- Role:', data.role)
}

createAdmin()
