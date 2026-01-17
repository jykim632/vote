-- =====================================================
-- Admin Email Verification Fields
-- =====================================================

ALTER TABLE admins
ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN verification_token TEXT,
ADD COLUMN verification_token_expires_at TIMESTAMPTZ;

-- 토큰 조회 인덱스
CREATE INDEX idx_admins_verification_token ON admins(verification_token) WHERE verification_token IS NOT NULL;

-- 기존 관리자는 인증 완료 처리
UPDATE admins SET email_verified = TRUE WHERE email_verified = FALSE;
