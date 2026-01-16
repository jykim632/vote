-- =====================================================
-- Electronic Voting System - Initial Schema
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- ENUM Types
-- =====================================================

CREATE TYPE election_status AS ENUM (
  'draft',      -- 작성 중
  'open',       -- 투표 진행 중
  'closed',     -- 투표 종료 (집계 전)
  'tallying',   -- 집계 중
  'completed'   -- 집계 완료
);

CREATE TYPE admin_role AS ENUM (
  'super_admin',  -- 전체 권한
  'admin'         -- 일반 관리자
);

CREATE TYPE audit_actor_type AS ENUM (
  'admin',
  'voter',
  'system'
);

-- =====================================================
-- Tables
-- =====================================================

-- 관리자
CREATE TABLE admins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role admin_role NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 선거
CREATE TABLE elections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT,
  max_select INT NOT NULL DEFAULT 1,
  min_select INT NOT NULL DEFAULT 1,
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  status election_status NOT NULL DEFAULT 'draft',
  public_key TEXT,  -- 클라이언트 암호화용 공개키
  result_hash TEXT, -- 집계 결과 해시 (검증용)
  created_by UUID NOT NULL REFERENCES admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT valid_select_range CHECK (min_select >= 0 AND max_select >= min_select),
  CONSTRAINT valid_time_range CHECK (end_at IS NULL OR start_at IS NULL OR end_at > start_at)
);

-- 후보자
CREATE TABLE candidates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  photo_url TEXT,
  description TEXT,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 유권자 (전체 풀)
CREATE TABLE voters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_phone UNIQUE (phone)
);

-- 선거별 유권자 등록 (명부)
CREATE TABLE voter_registrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  voter_id UUID NOT NULL REFERENCES voters(id) ON DELETE CASCADE,
  token TEXT,                    -- SMS 인증 토큰 (해시)
  token_expires_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,       -- 인증 완료 시각
  voted_at TIMESTAMPTZ,          -- 투표 완료 시각
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_election_voter UNIQUE (election_id, voter_id)
);

-- 암호화된 투표 (진행 중, voter 정보 없음 = 비밀투표)
CREATE TABLE encrypted_ballots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  encrypted_payload TEXT NOT NULL,  -- 암호화된 candidate_ids
  nonce TEXT NOT NULL,              -- 암호화 nonce
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  -- 주의: voter 정보 없음 (비밀투표 보장)
);

-- 투표 완료 증빙 (중복 방지용, 내용 없음)
CREATE TABLE vote_receipts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  voter_id UUID NOT NULL REFERENCES voters(id) ON DELETE CASCADE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_election_vote UNIQUE (election_id, voter_id)
  -- 주의: 투표 내용(candidate_ids) 없음 (비밀투표 보장)
);

-- 복호화된 투표 (집계 후 생성)
CREATE TABLE ballots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  -- 주의: voter 정보 없음
);

-- 개별 투표 기록 (ballot당 최대 max_select개)
CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ballot_id UUID NOT NULL REFERENCES ballots(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE
);

-- 무효표 (복호화 실패 또는 검증 실패)
CREATE TABLE invalid_ballots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID NOT NULL REFERENCES elections(id) ON DELETE CASCADE,
  encrypted_payload TEXT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 감사 로그
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  election_id UUID REFERENCES elections(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  actor_type audit_actor_type NOT NULL,
  actor_id UUID,  -- admin_id 또는 voter_id
  details JSONB,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- Indexes
-- =====================================================

-- 선거 조회
CREATE INDEX idx_elections_status ON elections(status);
CREATE INDEX idx_elections_created_by ON elections(created_by);

-- 후보자 조회
CREATE INDEX idx_candidates_election ON candidates(election_id);
CREATE INDEX idx_candidates_order ON candidates(election_id, display_order);

-- 유권자 조회
CREATE INDEX idx_voters_phone ON voters(phone);

-- 유권자 등록 조회
CREATE INDEX idx_voter_registrations_election ON voter_registrations(election_id);
CREATE INDEX idx_voter_registrations_voter ON voter_registrations(voter_id);
CREATE INDEX idx_voter_registrations_token ON voter_registrations(token) WHERE token IS NOT NULL;

-- 암호화된 투표 조회
CREATE INDEX idx_encrypted_ballots_election ON encrypted_ballots(election_id);

-- 투표 증빙 조회
CREATE INDEX idx_vote_receipts_election ON vote_receipts(election_id);

-- 복호화된 투표 조회
CREATE INDEX idx_ballots_election ON ballots(election_id);
CREATE INDEX idx_votes_ballot ON votes(ballot_id);
CREATE INDEX idx_votes_candidate ON votes(candidate_id);

-- 감사 로그 조회
CREATE INDEX idx_audit_logs_election ON audit_logs(election_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_type, actor_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

-- =====================================================
-- Functions
-- =====================================================

-- updated_at 자동 갱신
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 투표율 계산
CREATE OR REPLACE FUNCTION get_turnout(p_election_id UUID)
RETURNS TABLE(total_voters BIGINT, voted_count BIGINT, turnout_rate NUMERIC) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT AS total_voters,
    COUNT(vr.voted_at)::BIGINT AS voted_count,
    CASE
      WHEN COUNT(*) = 0 THEN 0
      ELSE ROUND(COUNT(vr.voted_at)::NUMERIC / COUNT(*)::NUMERIC * 100, 2)
    END AS turnout_rate
  FROM voter_registrations vr
  WHERE vr.election_id = p_election_id;
END;
$$ LANGUAGE plpgsql;

-- 득표 결과 조회
CREATE OR REPLACE FUNCTION get_election_results(p_election_id UUID)
RETURNS TABLE(
  candidate_id UUID,
  candidate_name TEXT,
  vote_count BIGINT,
  rank BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id AS candidate_id,
    c.name AS candidate_name,
    COUNT(v.id)::BIGINT AS vote_count,
    RANK() OVER (ORDER BY COUNT(v.id) DESC)::BIGINT AS rank
  FROM candidates c
  LEFT JOIN votes v ON v.candidate_id = c.id
  LEFT JOIN ballots b ON b.id = v.ballot_id AND b.election_id = p_election_id
  WHERE c.election_id = p_election_id
  GROUP BY c.id, c.name
  ORDER BY vote_count DESC, c.display_order;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Triggers
-- =====================================================

CREATE TRIGGER tr_admins_updated_at
  BEFORE UPDATE ON admins
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_elections_updated_at
  BEFORE UPDATE ON elections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER tr_candidates_updated_at
  BEFORE UPDATE ON candidates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

-- 모든 테이블에 RLS 활성화
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE voters ENABLE ROW LEVEL SECURITY;
ALTER TABLE voter_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE encrypted_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE vote_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE invalid_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Service Role은 모든 테이블 접근 가능 (서버 사이드)
-- Anon/Authenticated는 제한적 접근

-- Elections: 공개 선거 정보 조회 (진행 중인 선거)
CREATE POLICY "Public can view open elections"
  ON elections FOR SELECT
  USING (status IN ('open', 'completed'));

-- Candidates: 공개 선거의 후보자 조회
CREATE POLICY "Public can view candidates of open elections"
  ON candidates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM elections e
      WHERE e.id = candidates.election_id
      AND e.status IN ('open', 'completed')
    )
  );

-- Voter Registrations: 본인 정보만 조회 (인증된 세션)
-- 실제로는 JWT claim으로 voter_id 확인 필요
-- 서버 사이드에서 service_role로 처리 예정

-- Encrypted Ballots: 삽입만 허용 (조회 불가)
CREATE POLICY "Voters can submit encrypted ballots"
  ON encrypted_ballots FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM elections e
      WHERE e.id = encrypted_ballots.election_id
      AND e.status = 'open'
    )
  );

-- Vote Receipts: 삽입만 허용
CREATE POLICY "System can create vote receipts"
  ON vote_receipts FOR INSERT
  WITH CHECK (true);  -- 서버 사이드에서 검증

-- Audit Logs: 삽입만 허용 (조회는 관리자만)
CREATE POLICY "System can create audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true);

-- =====================================================
-- Initial Data (Optional)
-- =====================================================

-- 테스트용 super_admin 계정 (실제 배포 시 제거 또는 변경)
-- password: admin123 (bcrypt hash)
-- INSERT INTO admins (email, password_hash, name, role) VALUES
-- ('admin@example.com', '$2b$10$...', 'Super Admin', 'super_admin');
