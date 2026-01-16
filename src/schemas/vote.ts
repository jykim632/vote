import { z } from 'zod'

// 투표 플로우 단계
export const voteStepSchema = z.enum([
  'phone_input',
  'token_input',
  'vote',
  'completed',
])

// 전화번호 입력
export const phoneInputSchema = z.object({
  phone: z
    .string()
    .min(1, '전화번호를 입력해주세요')
    .regex(/^01[0-9]-?[0-9]{3,4}-?[0-9]{4}$/, '올바른 전화번호 형식이 아닙니다'),
})

// 토큰 입력
export const tokenInputSchema = z.object({
  token: z
    .string()
    .length(6, '인증번호 6자리를 입력해주세요')
    .regex(/^[0-9]{6}$/, '숫자 6자리를 입력해주세요'),
})

// API: SMS 발송 요청
export const authRequestSchema = z.object({
  phone: z
    .string()
    .min(1, '전화번호를 입력해주세요')
    .transform((val) => val.replace(/-/g, '')) // 하이픈 제거
    .refine((val) => /^01[0-9]{8,9}$/.test(val), '올바른 전화번호 형식이 아닙니다'),
})

// API: 토큰 검증 요청
export const authVerifySchema = z.object({
  phone: z
    .string()
    .min(1, '전화번호를 입력해주세요')
    .transform((val) => val.replace(/-/g, '')),
  token: z
    .string()
    .length(6, '인증번호 6자리를 입력해주세요')
    .regex(/^[0-9]{6}$/, '숫자 6자리를 입력해주세요'),
})

// API: 투표 제출 요청 (암호화 전 - 개발용)
export const voteSubmitSchema = z.object({
  candidate_ids: z.array(z.string().uuid()).min(1, '최소 1명을 선택해주세요'),
})

// 암호화된 투표 제출
export const submitVoteSchema = z.object({
  election_id: z.string().uuid(),
  encrypted_payload: z.string().min(1, '암호화된 투표 데이터가 필요합니다'),
  nonce: z.string().min(1, 'nonce가 필요합니다'),
})

// 집계 요청 (관리자)
export const tallyRequestSchema = z.object({
  election_id: z.string().uuid(),
  private_key: z.string().min(1, '개인키가 필요합니다'),
})

// 투표 결과 (집계 후)
export const electionResultSchema = z.object({
  candidate_id: z.string().uuid(),
  candidate_name: z.string(),
  vote_count: z.number().int().min(0),
  rank: z.number().int().min(1),
})

// 투표율 정보
export const turnoutSchema = z.object({
  total_voters: z.number().int().min(0),
  voted_count: z.number().int().min(0),
  turnout_rate: z.number().min(0).max(100),
})

export type VoteStep = z.infer<typeof voteStepSchema>
export type PhoneInput = z.infer<typeof phoneInputSchema>
export type TokenInput = z.infer<typeof tokenInputSchema>
export type AuthRequest = z.infer<typeof authRequestSchema>
export type AuthVerify = z.infer<typeof authVerifySchema>
export type VoteSubmit = z.infer<typeof voteSubmitSchema>
export type SubmitVoteInput = z.infer<typeof submitVoteSchema>
export type TallyRequestInput = z.infer<typeof tallyRequestSchema>
export type ElectionResult = z.infer<typeof electionResultSchema>
export type Turnout = z.infer<typeof turnoutSchema>
