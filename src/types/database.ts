// Supabase CLI로 자동 생성: npx supabase gen types typescript --project-id <project-id> > src/types/database.ts
// 아래는 수동 정의 (초기 개발용)

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type ElectionStatus = 'draft' | 'open' | 'closed' | 'tallying' | 'completed'
export type AdminRole = 'super_admin' | 'admin'
export type AuditActorType = 'admin' | 'voter' | 'system'
export type SmsMessageType = 'vote_link' | 'reminder'
export type SmsStatus = 'sent' | 'failed'

export interface Database {
  public: {
    Tables: {
      admins: {
        Row: {
          id: string
          email: string
          password_hash: string
          name: string
          role: AdminRole
          email_verified: boolean
          verification_token: string | null
          verification_token_expires_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          password_hash: string
          name: string
          role?: AdminRole
          email_verified?: boolean
          verification_token?: string | null
          verification_token_expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          password_hash?: string
          name?: string
          role?: AdminRole
          email_verified?: boolean
          verification_token?: string | null
          verification_token_expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      elections: {
        Row: {
          id: string
          title: string
          description: string | null
          max_select: number
          min_select: number
          start_at: string | null
          end_at: string | null
          status: ElectionStatus
          public_key: string | null
          result_hash: string | null
          created_by: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          max_select?: number
          min_select?: number
          start_at?: string | null
          end_at?: string | null
          status?: ElectionStatus
          public_key?: string | null
          result_hash?: string | null
          created_by: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          max_select?: number
          min_select?: number
          start_at?: string | null
          end_at?: string | null
          status?: ElectionStatus
          public_key?: string | null
          result_hash?: string | null
          created_by?: string
          created_at?: string
          updated_at?: string
        }
      }
      candidates: {
        Row: {
          id: string
          election_id: string
          name: string
          photo_url: string | null
          description: string | null
          display_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          election_id: string
          name: string
          photo_url?: string | null
          description?: string | null
          display_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          name?: string
          photo_url?: string | null
          description?: string | null
          display_order?: number
          created_at?: string
          updated_at?: string
        }
      }
      voters: {
        Row: {
          id: string
          name: string
          phone: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          phone: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          phone?: string
          created_at?: string
        }
      }
      voter_registrations: {
        Row: {
          id: string
          election_id: string
          voter_id: string
          token: string | null
          token_expires_at: string | null
          verified_at: string | null
          voted_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          election_id: string
          voter_id: string
          token?: string | null
          token_expires_at?: string | null
          verified_at?: string | null
          voted_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          voter_id?: string
          token?: string | null
          token_expires_at?: string | null
          verified_at?: string | null
          voted_at?: string | null
          created_at?: string
        }
      }
      encrypted_ballots: {
        Row: {
          id: string
          election_id: string
          encrypted_payload: string
          nonce: string
          created_at: string
        }
        Insert: {
          id?: string
          election_id: string
          encrypted_payload: string
          nonce: string
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          encrypted_payload?: string
          nonce?: string
          created_at?: string
        }
      }
      vote_receipts: {
        Row: {
          id: string
          election_id: string
          voter_id: string
          submitted_at: string
        }
        Insert: {
          id?: string
          election_id: string
          voter_id: string
          submitted_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          voter_id?: string
          submitted_at?: string
        }
      }
      ballots: {
        Row: {
          id: string
          election_id: string
          created_at: string
        }
        Insert: {
          id?: string
          election_id: string
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          created_at?: string
        }
      }
      votes: {
        Row: {
          id: string
          ballot_id: string
          candidate_id: string
        }
        Insert: {
          id?: string
          ballot_id: string
          candidate_id: string
        }
        Update: {
          id?: string
          ballot_id?: string
          candidate_id?: string
        }
      }
      invalid_ballots: {
        Row: {
          id: string
          election_id: string
          encrypted_payload: string | null
          reason: string
          created_at: string
        }
        Insert: {
          id?: string
          election_id: string
          encrypted_payload?: string | null
          reason: string
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          encrypted_payload?: string | null
          reason?: string
          created_at?: string
        }
      }
      audit_logs: {
        Row: {
          id: string
          election_id: string | null
          action: string
          actor_type: AuditActorType
          actor_id: string | null
          details: Json | null
          ip_address: string | null
          created_at: string
        }
        Insert: {
          id?: string
          election_id?: string | null
          action: string
          actor_type: AuditActorType
          actor_id?: string | null
          details?: Json | null
          ip_address?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string | null
          action?: string
          actor_type?: AuditActorType
          actor_id?: string | null
          details?: Json | null
          ip_address?: string | null
          created_at?: string
        }
      }
      sms_logs: {
        Row: {
          id: string
          election_id: string
          voter_registration_id: string
          phone: string
          message_type: SmsMessageType
          status: SmsStatus
          error_message: string | null
          sent_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          election_id: string
          voter_registration_id: string
          phone: string
          message_type: SmsMessageType
          status: SmsStatus
          error_message?: string | null
          sent_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          election_id?: string
          voter_registration_id?: string
          phone?: string
          message_type?: SmsMessageType
          status?: SmsStatus
          error_message?: string | null
          sent_by?: string | null
          created_at?: string
        }
      }
    }
    Functions: {
      get_turnout: {
        Args: { p_election_id: string }
        Returns: {
          total_voters: number
          voted_count: number
          turnout_rate: number
        }[]
      }
      get_election_results: {
        Args: { p_election_id: string }
        Returns: {
          candidate_id: string
          candidate_name: string
          vote_count: number
          rank: number
        }[]
      }
    }
    Enums: {
      election_status: ElectionStatus
      admin_role: AdminRole
      audit_actor_type: AuditActorType
      sms_message_type: SmsMessageType
      sms_status: SmsStatus
    }
  }
}
