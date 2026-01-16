import { z } from 'zod'

export const electionStatusSchema = z.enum([
  'draft',
  'open',
  'closed',
  'tallying',
  'completed',
])

// 기본 필드 스키마 (refine 전)
const electionFieldsSchema = z.object({
  title: z.string().min(1, '제목을 입력해주세요').max(200),
  description: z.string().max(2000).optional(),
  max_select: z.number().int().min(1).default(1),
  min_select: z.number().int().min(0).default(1),
  start_at: z.string().datetime().optional(),
  end_at: z.string().datetime().optional(),
})

// 생성용 (검증 포함)
export const createElectionSchema = electionFieldsSchema.refine(
  (data) => data.min_select <= data.max_select,
  { message: '최소 선택 수는 최대 선택 수보다 클 수 없습니다', path: ['min_select'] }
).refine(
  (data) => !data.start_at || !data.end_at || new Date(data.end_at) > new Date(data.start_at),
  { message: '종료 시간은 시작 시간보다 뒤여야 합니다', path: ['end_at'] }
)

// 수정용 (부분 업데이트)
export const updateElectionSchema = electionFieldsSchema.partial()

export const electionSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  max_select: z.number(),
  min_select: z.number(),
  start_at: z.string().nullable(),
  end_at: z.string().nullable(),
  status: electionStatusSchema,
  public_key: z.string().nullable(),
  result_hash: z.string().nullable(),
  created_by: z.string().uuid(),
  created_at: z.string(),
  updated_at: z.string(),
})

export type CreateElectionInput = z.infer<typeof createElectionSchema>
export type UpdateElectionInput = z.infer<typeof updateElectionSchema>
export type Election = z.infer<typeof electionSchema>
