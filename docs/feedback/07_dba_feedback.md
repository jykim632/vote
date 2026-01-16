# 전자 투표 시스템 DB 스키마 DBA 검토 보고서

## 1. 스키마 정규화 수준 적절성

### 현재 상태: 3NF (제3정규형) 준수 - 적절함

| 테이블 | 정규화 수준 | 평가 |
|--------|------------|------|
| admin | 3NF | 적절 |
| election | 3NF | 적절 |
| candidate | 3NF | 적절 |
| voter | 3NF | 적절 |
| sms_token | 3NF | 적절 |
| ballot | 3NF | 적절 |
| vote | 3NF | 적절 |

### 검토 의견

**장점:**
- `ballot`과 `vote` 분리로 비밀투표 구현 - 핵심 요구사항 충족
- 적절한 외래키 관계 설정
- 중복 데이터 최소화

**개선 권장사항:**

```sql
-- 1. election 테이블: status를 별도 enum/lookup 테이블로 분리 권장
CREATE TYPE election_status AS ENUM ('draft', 'scheduled', 'active', 'closed', 'archived');

-- 2. voter 테이블에 election_id FK 존재 - 정규화 적절
-- 단, voter가 여러 선거에 참여할 경우 데이터 중복 발생
-- 현재 설계는 "선거별 유권자 명부" 개념으로 적절함 (300명 규모)

-- 3. sms_token.attempts 컬럼 - 비정규화지만 성능상 허용 가능
```

**비밀투표 무결성 검증:**
```
voter -> ballot (voter_id FK) -> vote (ballot_id FK) -> candidate
```
- `vote` 테이블에서 `voter_id`를 직접 참조하지 않아 익명성 보장
- **주의**: `ballot.voter_id`가 존재하므로 DB 레벨에서는 추적 가능
- 권장: 투표 완료 후 `ballot.voter_id`를 NULL 처리하는 로직 고려

---

## 2. 인덱스 전략 분석

### 현재 계획된 인덱스 평가

| 인덱스 | 용도 | 평가 |
|--------|------|------|
| election(status) | 상태별 조회 | **낮은 카디널리티** - 효과 제한적 |
| candidate(election_id) | 선거별 후보 조회 | 필수 |
| voter(election_id) | 선거별 유권자 조회 | 필수 |
| voter(phone) | 전화번호 검색 | 필수 |
| sms_token(voter_id) | 토큰 조회 | 필수 |
| sms_token(expires_at) | 만료 토큰 정리 | 유용 |
| ballot(election_id) | 투표 현황 | 필수 |
| vote(ballot_id) | 투표 내역 | 필수 |
| vote(candidate_id) | 득표 집계 | **핵심** |

### 권장 인덱스 추가/수정

```sql
-- 1. 복합 인덱스로 변경 권장 (커버링 인덱스 효과)
CREATE INDEX idx_voter_election_phone ON voter(election_id, phone);
-- voter(election_id)와 voter(phone) 개별 인덱스 대체

-- 2. SMS 토큰 조회 최적화 (인증 시 핵심 쿼리)
CREATE INDEX idx_sms_token_voter_expires
ON sms_token(voter_id, expires_at DESC)
WHERE verified_at IS NULL;
-- Partial Index: 미인증 토큰만 인덱싱

-- 3. 집계 쿼리 최적화 (가장 빈번한 쿼리)
CREATE INDEX idx_vote_candidate_ballot
ON vote(candidate_id, ballot_id);
-- 득표 집계: SELECT candidate_id, COUNT(*) FROM vote GROUP BY candidate_id

-- 4. 투표율 계산 최적화
CREATE INDEX idx_ballot_election_created
ON ballot(election_id, created_at);

-- 5. election(status) 개선 - 복합 인덱스로
CREATE INDEX idx_election_status_dates
ON election(status, start_at, end_at);

-- 6. 선거 종료 후 결과 조회용 (덜 빈번하지만 중요)
CREATE INDEX idx_candidate_election_order
ON candidate(election_id, display_order);
```

### 인덱스 주의사항

```sql
-- UUID PK 사용 시 B-tree 인덱스 단편화 문제
-- 해결책 1: UUID v7 사용 (시간 기반 정렬)
-- 해결책 2: 정기적 REINDEX 스케줄링
REINDEX TABLE vote;
REINDEX TABLE ballot;
```

---

## 3. UUID vs Serial PK 분석

### 현재 선택: UUID - 전체 테이블

| 관점 | UUID | Serial/BigSerial |
|------|------|------------------|
| **저장 공간** | 16 bytes | 4-8 bytes |
| **인덱스 성능** | 랜덤 삽입으로 단편화 | 순차 삽입 최적화 |
| **분산 환경** | 충돌 없음 | 시퀀스 동기화 필요 |
| **보안** | ID 예측 불가 | 순차적 예측 가능 |
| **URL 노출** | 안전 | 취약 |

### 권장사항: 하이브리드 접근

```sql
-- 1. 외부 노출 테이블: UUID 유지 (보안상 필수)
--    election, candidate, voter, ballot

-- 2. 내부 전용 테이블: BigSerial 고려 가능
--    admin (관리자 수 적음, 성능 영향 미미)
--    sms_token (단기 보관, 대량 삽입)
--    vote (가장 대량, 성능 민감)

-- 3. UUID v7 사용 권장 (PostgreSQL 17+ 또는 확장 사용)
CREATE EXTENSION IF NOT EXISTS pg_uuidv7;

-- vote 테이블 예시: 성능 최적화 버전
CREATE TABLE vote (
    id BIGSERIAL PRIMARY KEY,          -- 내부 PK
    public_id UUID DEFAULT uuid_generate_v7(), -- 외부 참조용
    ballot_id UUID NOT NULL REFERENCES ballot(id),
    candidate_id UUID NOT NULL REFERENCES candidate(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 300명/50후보/5선택 시나리오 영향도

- 최대 투표 레코드: 300 * 5 = 1,500건
- **결론**: 현재 규모에서 UUID 성능 영향 무시 가능
- 10,000명+ 규모 확장 시 재검토 필요

---

## 4. 성능 병목 예상 지점

### 4.1 Hot Spot 분석

```
투표 시간대 동시 접속 시나리오 (300명, 30분 내 투표)
├── Peak: 분당 10-20 투표
├── 동시 트랜잭션: 5-10개
└── 병목 가능성: 낮음 (현재 규모)
```

### 4.2 주요 병목 지점

#### (1) SMS 토큰 검증 - 중간 위험

```sql
-- 문제 쿼리
SELECT * FROM sms_token
WHERE voter_id = $1
  AND token = $2
  AND expires_at > NOW()
  AND verified_at IS NULL;

-- 해결: Partial Index
CREATE INDEX idx_sms_pending
ON sms_token(voter_id, token, expires_at)
WHERE verified_at IS NULL;
```

#### (2) 중복 투표 체크 - 높은 위험

```sql
-- 투표 제출 시 핵심 체크
BEGIN;
SELECT id FROM ballot
WHERE election_id = $1 AND voter_id = $2
FOR UPDATE;  -- Lock 경합 가능

INSERT INTO ballot (...);
INSERT INTO vote (...);  -- 5건
COMMIT;

-- 해결: UPSERT 패턴 또는 Advisory Lock
SELECT pg_advisory_xact_lock(hashtext($election_id || $voter_id));
```

#### (3) 실시간 집계 - 중간 위험

```sql
-- 관리자 대시보드 실시간 집계
SELECT c.id, c.name, COUNT(v.id) as votes
FROM candidate c
LEFT JOIN vote v ON v.candidate_id = c.id
LEFT JOIN ballot b ON v.ballot_id = b.id
WHERE c.election_id = $1
GROUP BY c.id;

-- 해결: Materialized View + 주기적 갱신
CREATE MATERIALIZED VIEW vote_summary AS
SELECT
    c.election_id,
    c.id as candidate_id,
    c.name,
    COUNT(v.id) as vote_count
FROM candidate c
LEFT JOIN vote v ON v.candidate_id = c.id
GROUP BY c.election_id, c.id, c.name;

-- 투표 종료 후 또는 1분 주기 갱신
REFRESH MATERIALIZED VIEW CONCURRENTLY vote_summary;
```

#### (4) 투표율 계산 - 낮은 위험

```sql
-- 현재
SELECT
    (SELECT COUNT(*) FROM ballot WHERE election_id = $1) as voted,
    (SELECT COUNT(*) FROM voter WHERE election_id = $1) as total;

-- 최적화: election 테이블에 캐시 컬럼 추가 (비정규화)
ALTER TABLE election ADD COLUMN voter_count INT DEFAULT 0;
ALTER TABLE election ADD COLUMN voted_count INT DEFAULT 0;

-- 트리거로 자동 갱신
CREATE OR REPLACE FUNCTION update_voted_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE election SET voted_count = voted_count + 1
    WHERE id = NEW.election_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

## 5. 파티셔닝/샤딩 필요성

### 현재 규모 평가

| 테이블 | 예상 레코드 (1회 선거) | 연간 (10회) | 파티셔닝 필요? |
|--------|----------------------|-------------|---------------|
| election | 1 | 10 | 불필요 |
| candidate | 50 | 500 | 불필요 |
| voter | 300 | 3,000 | 불필요 |
| ballot | 300 | 3,000 | 불필요 |
| vote | 1,500 | 15,000 | 불필요 |
| sms_token | 300-600 | 6,000 | **정리 필요** |

### 권장사항

#### 현재 단계: 파티셔닝 불필요

```
100만 레코드 미만 - 단일 테이블로 충분
PostgreSQL 단일 인스턴스로 처리 가능
```

#### 확장 시나리오 (10,000명+ 규모)

```sql
-- 1. vote 테이블 Range 파티셔닝 (election_id 기준)
CREATE TABLE vote (
    id UUID PRIMARY KEY,
    ballot_id UUID NOT NULL,
    candidate_id UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
) PARTITION BY LIST (election_id);

-- 선거별 파티션 생성
CREATE TABLE vote_election_abc123
PARTITION OF vote FOR VALUES IN ('abc123-...');

-- 2. sms_token 시간 기반 파티셔닝 (자동 정리용)
CREATE TABLE sms_token (
    ...
) PARTITION BY RANGE (created_at);

CREATE TABLE sms_token_2024_01
PARTITION OF sms_token
FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
```

#### 샤딩: 불필요

- 현재 규모에서 샤딩은 과잉 설계
- 단일 PostgreSQL로 수백만 레코드까지 처리 가능
- SaaS 확장 시에도 테넌트별 DB 분리가 샤딩보다 관리 용이

---

## 6. 백업/복구 고려사항

### 6.1 데이터 분류 및 백업 전략

| 데이터 유형 | 테이블 | RTO | RPO | 백업 방식 |
|------------|--------|-----|-----|----------|
| 핵심 (투표 결과) | ballot, vote | 1시간 | 0 (손실 불가) | 실시간 WAL |
| 중요 (설정) | election, candidate, voter | 4시간 | 1시간 | 시간별 스냅샷 |
| 일반 | admin, sms_token | 24시간 | 4시간 | 일별 백업 |

### 6.2 PostgreSQL 백업 구성

```sql
-- 1. WAL 아카이빙 설정 (postgresql.conf)
wal_level = replica
archive_mode = on
archive_command = 'cp %p /backup/wal/%f'

-- 2. 연속 백업 (pg_basebackup)
pg_basebackup -D /backup/base -Ft -z -P

-- 3. Point-in-Time Recovery 가능
```

### 6.3 투표 진행 중 특별 고려사항

```sql
-- 투표 중 백업 시 일관성 보장
BEGIN;
LOCK TABLE ballot IN SHARE MODE;
LOCK TABLE vote IN SHARE MODE;
-- pg_dump 실행
COMMIT;

-- 또는 pg_dump --serializable-deferrable 옵션 사용
```

### 6.4 복구 시나리오별 대응

| 시나리오 | 대응 방안 |
|---------|----------|
| 실수로 데이터 삭제 | PITR로 특정 시점 복구 |
| 투표 중 서버 장애 | WAL 재생으로 최신 상태 복구 |
| 선거 결과 감사 요청 | 선거 종료 시점 스냅샷 보관 |
| 랜섬웨어/재해 | 오프사이트 백업에서 복구 |

### 6.5 감사(Audit) 로그 테이블 추가 권장

```sql
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id UUID NOT NULL,
    action VARCHAR(10) NOT NULL, -- INSERT, UPDATE, DELETE
    old_data JSONB,
    new_data JSONB,
    performed_by UUID,
    performed_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address INET
);

CREATE INDEX idx_audit_table_record ON audit_log(table_name, record_id);
CREATE INDEX idx_audit_performed_at ON audit_log(performed_at);

-- 트리거로 자동 기록
CREATE OR REPLACE FUNCTION audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO audit_log (table_name, record_id, action, old_data, new_data)
    VALUES (
        TG_TABLE_NAME,
        COALESCE(NEW.id, OLD.id),
        TG_OP,
        CASE WHEN TG_OP != 'INSERT' THEN row_to_json(OLD) END,
        CASE WHEN TG_OP != 'DELETE' THEN row_to_json(NEW) END
    );
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;
```

---

## 7. 추가 권장사항

### 7.1 제약조건 강화

```sql
-- 1. 투표 수 제한 (애플리케이션 레벨 + DB 레벨)
CREATE OR REPLACE FUNCTION check_vote_limit()
RETURNS TRIGGER AS $$
DECLARE
    vote_count INT;
    max_select INT;
BEGIN
    SELECT COUNT(*) INTO vote_count FROM vote WHERE ballot_id = NEW.ballot_id;
    SELECT e.max_select INTO max_select
    FROM election e
    JOIN ballot b ON b.election_id = e.id
    WHERE b.id = NEW.ballot_id;

    IF vote_count >= max_select THEN
        RAISE EXCEPTION 'Maximum votes exceeded';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_vote_limit
BEFORE INSERT ON vote
FOR EACH ROW EXECUTE FUNCTION check_vote_limit();

-- 2. 선거 기간 외 투표 방지
ALTER TABLE election ADD CONSTRAINT chk_election_dates
CHECK (start_at < end_at);

-- 3. min_select <= max_select
ALTER TABLE election ADD CONSTRAINT chk_select_range
CHECK (min_select <= max_select AND min_select >= 0);
```

### 7.2 연결 풀링

```
PostgreSQL 권장 설정:
├── max_connections: 100-200
├── PgBouncer 사용 권장
├── Transaction pooling mode
└── 연결당 statement timeout: 30초
```

### 7.3 데이터 보존 정책

```sql
-- sms_token 자동 정리 (1일 이상 된 토큰)
DELETE FROM sms_token
WHERE created_at < NOW() - INTERVAL '1 day';

-- 선거 종료 후 voter 개인정보 익명화 (GDPR 고려)
UPDATE voter
SET phone = 'REDACTED', name = 'VOTER_' || id::text
WHERE election_id = $1
  AND (SELECT status FROM election WHERE id = $1) = 'archived';
```

---

## 8. 최종 권장 스키마 (개선안)

```sql
-- 개선된 전체 스키마
CREATE TYPE election_status AS ENUM ('draft', 'scheduled', 'active', 'closed', 'archived');

CREATE TABLE admin (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE election (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    max_select SMALLINT NOT NULL DEFAULT 1,
    min_select SMALLINT NOT NULL DEFAULT 1,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    status election_status DEFAULT 'draft',
    voter_count INT DEFAULT 0,      -- 캐시
    voted_count INT DEFAULT 0,      -- 캐시
    created_by UUID REFERENCES admin(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT chk_dates CHECK (start_at < end_at),
    CONSTRAINT chk_select CHECK (min_select <= max_select AND min_select >= 0)
);

CREATE TABLE candidate (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id UUID NOT NULL REFERENCES election(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    photo_url TEXT,
    label VARCHAR(100),
    display_order SMALLINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(election_id, name)
);

CREATE TABLE voter (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id UUID NOT NULL REFERENCES election(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(election_id, phone)
);

CREATE TABLE sms_token (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voter_id UUID NOT NULL REFERENCES voter(id) ON DELETE CASCADE,
    token VARCHAR(6) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    attempts SMALLINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE ballot (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    election_id UUID NOT NULL REFERENCES election(id),
    voter_id UUID REFERENCES voter(id),  -- NULL 가능 (익명화 후)
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(election_id, voter_id)
);

CREATE TABLE vote (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ballot_id UUID NOT NULL REFERENCES ballot(id) ON DELETE CASCADE,
    candidate_id UUID NOT NULL REFERENCES candidate(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(ballot_id, candidate_id)
);

-- 권장 인덱스
CREATE INDEX idx_candidate_election ON candidate(election_id, display_order);
CREATE INDEX idx_voter_election_phone ON voter(election_id, phone);
CREATE INDEX idx_sms_pending ON sms_token(voter_id, expires_at) WHERE verified_at IS NULL;
CREATE INDEX idx_ballot_election ON ballot(election_id, created_at);
CREATE INDEX idx_vote_candidate ON vote(candidate_id);
CREATE INDEX idx_vote_ballot ON vote(ballot_id);
CREATE INDEX idx_election_status ON election(status, end_at);
```

---

## 요약

| 항목 | 현재 상태 | 권장 조치 |
|------|----------|----------|
| 정규화 | 3NF 적절 | 유지 + 성능용 비정규화 일부 추가 |
| 인덱스 | 기본적 | 복합 인덱스, Partial Index 추가 |
| PK 전략 | UUID 전체 | 유지 (현재 규모 적합), UUID v7 권장 |
| 성능 병목 | 낮음 | 중복 투표 체크 Lock 주의 |
| 파티셔닝 | 불필요 | 10,000명+ 시 재검토 |
| 백업 | 미설정 | WAL + 일별 스냅샷 + PITR |
