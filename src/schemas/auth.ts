import { z } from 'zod'

// SMS 인증 요청
export const requestAuthSchema = z.object({
  election_id: z.string().uuid(),
  phone: z.string().min(10).max(13),
})

// SMS 인증 확인
export const verifyAuthSchema = z.object({
  election_id: z.string().uuid(),
  phone: z.string().min(10).max(13),
  token: z.string().length(6, '인증번호는 6자리입니다'),
})

// 관리자 로그인
export const adminLoginSchema = z.object({
  email: z.string().email('올바른 이메일을 입력해주세요'),
  password: z.string().min(8, '비밀번호는 8자 이상이어야 합니다'),
})

// 관리자 회원가입
export const adminRegisterSchema = z.object({
  email: z.string().email('올바른 이메일을 입력해주세요'),
  password: z.string()
    .min(8, '비밀번호는 8자 이상이어야 합니다')
    .regex(/[A-Z]/, '대문자를 포함해야 합니다')
    .regex(/[a-z]/, '소문자를 포함해야 합니다')
    .regex(/[0-9]/, '숫자를 포함해야 합니다'),
  name: z.string().min(2, '이름은 2자 이상이어야 합니다').max(50),
})

export type RequestAuthInput = z.infer<typeof requestAuthSchema>
export type VerifyAuthInput = z.infer<typeof verifyAuthSchema>
export type AdminLoginInput = z.infer<typeof adminLoginSchema>
export type AdminRegisterInput = z.infer<typeof adminRegisterSchema>
