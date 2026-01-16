import { z } from 'zod'

// 전화번호 형식: 010-1234-5678 또는 01012345678
const phoneRegex = /^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/

export const voterSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  phone: z.string(),
  created_at: z.string(),
})

export const createVoterSchema = z.object({
  name: z.string().min(1, '이름을 입력해주세요').max(50),
  phone: z.string().regex(phoneRegex, '올바른 전화번호 형식이 아닙니다'),
})

// CSV 업로드용 (명부)
export const voterCsvRowSchema = z.object({
  name: z.string().min(1),
  phone: z.string().transform((val) => val.replace(/-/g, '')), // 하이픈 제거
})

export const voterRegistrationSchema = z.object({
  id: z.string().uuid(),
  election_id: z.string().uuid(),
  voter_id: z.string().uuid(),
  token: z.string().nullable(),
  token_expires_at: z.string().nullable(),
  verified_at: z.string().nullable(),
  voted_at: z.string().nullable(),
  created_at: z.string(),
})

export type Voter = z.infer<typeof voterSchema>
export type CreateVoterInput = z.infer<typeof createVoterSchema>
export type VoterCsvRow = z.infer<typeof voterCsvRowSchema>
export type VoterRegistration = z.infer<typeof voterRegistrationSchema>
