import { z } from 'zod'

export const createCandidateSchema = z.object({
  election_id: z.string().uuid(),
  name: z.string().min(1, '이름을 입력해주세요').max(100),
  photo_url: z.string().url().optional().or(z.literal('')),
  description: z.string().max(1000).optional(),
  display_order: z.number().int().min(0).default(0),
})

export const updateCandidateSchema = createCandidateSchema.partial().omit({ election_id: true })

export const candidateSchema = z.object({
  id: z.string().uuid(),
  election_id: z.string().uuid(),
  name: z.string(),
  photo_url: z.string().nullable(),
  description: z.string().nullable(),
  display_order: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
})

export type CreateCandidateInput = z.infer<typeof createCandidateSchema>
export type UpdateCandidateInput = z.infer<typeof updateCandidateSchema>
export type Candidate = z.infer<typeof candidateSchema>
