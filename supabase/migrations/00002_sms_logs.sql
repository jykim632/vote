-- =====================================================
-- SMS 발송 이력 테이블
-- =====================================================

-- SMS 발송 메시지 유형
CREATE TYPE sms_message_type AS ENUM (
  'vote_link',   -- 투표 링크 발송
  'reminder'     -- 투표 독려
);

-- SMS 발송 상태
CREATE TYPE sms_status AS ENUM (
  'sent',        -- 발송 완료
  'failed'       -- 발송 실패
);

-- SMS 발송 이력 테이블
CREATE TABLE sms_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  voter_registration_id UUID NOT NULL REFERENCES voter_registrations(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  message_type sms_message_type NOT NULL,
  status sms_status NOT NULL,
  error_message TEXT,
  sent_by UUID REFERENCES admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX idx_sms_logs_election ON sms_logs(election_id);
CREATE INDEX idx_sms_logs_voter_registration ON sms_logs(voter_registration_id);
CREATE INDEX idx_sms_logs_created ON sms_logs(created_at DESC);

-- =====================================================
-- RLS
-- =====================================================

ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY;

-- 관리자만 조회 가능 (Service Role로 처리)
