# 전자 투표 시스템 보안 취약점 분석 보고서

## 요약 (Executive Summary)

본 분석은 300명 규모 유권자 대상 전자투표 MVP 시스템의 설계를 검토한 것입니다. 6개 영역에서 **총 23개의 잠재적 취약점**을 식별했으며, 이 중 **Critical 4개, High 8개, Medium 7개, Low 4개**로 분류됩니다.

---

## 1. 인증 우회 가능성 (Authentication Bypass)

### 1.1 SMS 인증 취약점

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **Critical** | SMS 토큰 브루트포스 | 6자리 숫자 토큰 = 1,000,000 조합. Rate limiting 없이 3분 내 전수조사 가능 |
| **High** | SMS 스푸핑/스니핑 | SS7 프로토콜 취약점을 통한 SMS 가로채기 가능 |
| **High** | SIM 스와핑 | 통신사 사회공학 공격으로 전화번호 탈취 |
| **Medium** | 토큰 재사용 | 토큰 사용 후 즉시 무효화 미구현 시 재사용 가능 |

**공격 시나리오:**
```
1. 공격자가 대상 전화번호로 SMS 인증 요청
2. Rate limiting이 IP 기반만 적용된 경우 → 분산 공격으로 우회
3. 3분 내 100,000회 시도 시 10% 확률로 토큰 적중
```

**권장 대책:**
- 토큰 길이 8자리 이상 + 영숫자 혼합 권장
- 전화번호당 시도 횟수 제한 (5회/시간)
- 실패 시 지수적 백오프 (1초 → 2초 → 4초...)
- 토큰 검증 시 timing attack 방지 (constant-time comparison)

### 1.2 JWT 취약점

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **High** | 알고리즘 혼동 공격 | `alg: none` 또는 RS256→HS256 다운그레이드 |
| **Medium** | 토큰 탈취 | XSS를 통한 localStorage JWT 탈취 |
| **Medium** | 리프레시 토큰 미구현 | 투표자 JWT 30분, 갱신 없이 세션 하이재킹 위험 |

**공격 시나리오:**
```javascript
// 알고리즘 혼동 공격 예시
{
  "alg": "none",  // 서명 검증 우회
  "typ": "JWT"
}
// 또는 공개키를 비밀키로 사용하여 HS256 서명
```

**권장 대책:**
```typescript
// 안전한 JWT 검증
jwt.verify(token, secretKey, {
  algorithms: ['HS256'],  // 명시적 알고리즘 지정
  issuer: 'voting-system',
  audience: 'voters'
});
```

---

## 2. 투표 조작 가능성 (Vote Manipulation)

### 2.1 중복 투표

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **Critical** | Race Condition | 동시 요청으로 ballot 중복 생성 가능 |
| **High** | Ballot ID 예측 | Sequential ID 사용 시 타인 ballot 접근 |

**Race Condition 공격:**
```
시간  Thread A              Thread B
T1    SELECT ballot         SELECT ballot
      WHERE voter_id=1      WHERE voter_id=1
T2    → 없음                → 없음
T3    INSERT ballot         INSERT ballot
T4    → 성공 (투표 1)       → 성공 (투표 2) ← 중복!
```

**권장 대책:**
```sql
-- 데이터베이스 레벨 UNIQUE 제약조건 필수
ALTER TABLE ballot
ADD CONSTRAINT unique_voter_election
UNIQUE (voter_id, election_id);

-- 또는 트랜잭션 + SELECT FOR UPDATE
BEGIN;
SELECT * FROM ballot WHERE voter_id = $1 FOR UPDATE;
-- 없으면 INSERT
COMMIT;
```

### 2.2 집계 조작

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **High** | SQL Injection (TypeORM 우회) | Raw Query 사용 시 취약 |
| **Medium** | 관리자 권한 남용 | 집계 쿼리 직접 조작 가능성 |

**취약한 코드 예시:**
```typescript
// 위험: Raw Query에서 문자열 연결
const results = await connection.query(
  `SELECT * FROM vote WHERE candidate_id = ${candidateId}`
);

// 안전: Parameterized Query
const results = await connection.query(
  `SELECT * FROM vote WHERE candidate_id = $1`,
  [candidateId]
);
```

---

## 3. 익명성 침해 가능성 (Anonymity Breach)

### 3.1 데이터베이스 레벨

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **Critical** | Timing Correlation | ballot.created_at과 vote.created_at 시간 일치로 연결 가능 |
| **High** | 순차적 ID 상관관계 | ballot_id와 vote의 삽입 순서로 매핑 가능 |

**Timing Attack 시나리오:**
```sql
-- ballot과 vote의 생성 시간이 거의 동일
SELECT b.voter_id, v.candidate_id
FROM ballot b
JOIN vote v ON b.id = v.ballot_id
WHERE ABS(EXTRACT(EPOCH FROM b.created_at - v.created_at)) < 1;
-- 1초 이내 생성된 레코드 = 높은 상관관계
```

**권장 대책:**
1. vote 테이블에서 created_at 제거 또는 랜덤 지연 삽입
2. UUID v4 사용 (순차 ID 대신)
3. 배치 처리로 시간 분리: ballot 생성 → 큐 → vote 저장

### 3.2 로그/메타데이터 레벨

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **High** | 서버 로그 상관관계 | IP/User-Agent + 타임스탬프로 투표 내용 추론 |
| **Medium** | API 응답 타이밍 | 후보 수에 따른 응답 시간 차이로 선택 추론 |

**로그 분석 공격:**
```
[2024-01-15 10:30:15] POST /api/ballot - IP: 1.2.3.4 - voter_id: 123
[2024-01-15 10:30:15] POST /api/vote - IP: 1.2.3.4 - candidate_ids: [5,12,27]
→ voter_id 123 = candidate 5, 12, 27 투표 확정
```

---

## 4. API 취약점

### 4.1 인증/인가 취약점

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **High** | IDOR (Insecure Direct Object Reference) | `/api/ballot/{id}` 타인 ballot 접근 |
| **High** | 권한 상승 | 투표자 토큰으로 관리자 API 접근 시도 |
| **Medium** | Missing Function Level Access Control | 일부 엔드포인트 인가 검사 누락 |

**IDOR 취약점 예시:**
```http
GET /api/elections/1/results HTTP/1.1
Authorization: Bearer <voter_token>
# 투표 종료 전 결과 조회 가능?

GET /api/voters/123 HTTP/1.1
Authorization: Bearer <admin_token>
# 다른 유권자 정보 노출?
```

### 4.2 입력 검증

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **Medium** | max_select 우회 | 클라이언트 검증만 의존 시 서버 우회 가능 |
| **Low** | 전화번호 형식 | 국제번호, 특수문자 처리 미흡 |

**권장 검증 로직:**
```typescript
// 서버 측 필수 검증
@Post('vote')
async submitVote(@Body() dto: SubmitVoteDto) {
  // 1. 선거 상태 확인
  if (election.status !== 'active') throw new ForbiddenException();

  // 2. 선택 수 검증
  if (dto.candidateIds.length > election.maxSelect) {
    throw new BadRequestException('Too many candidates selected');
  }

  // 3. 후보 유효성 검증
  const validCandidates = await this.candidateRepo.findByIds(dto.candidateIds);
  if (validCandidates.length !== dto.candidateIds.length) {
    throw new BadRequestException('Invalid candidate ID');
  }

  // 4. 중복 제출 확인 (트랜잭션 내)
  // ...
}
```

---

## 5. 데이터 노출 위험

### 5.1 민감 정보 노출

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **High** | 유권자 명부 노출 | CSV 업로드 파일 접근 가능 경로 |
| **Medium** | 에러 메시지 상세 정보 | Stack trace, DB 스키마 노출 |
| **Low** | API 응답 과잉 노출 | voter 객체 전체 반환 |

**안전한 에러 처리:**
```typescript
// 위험: 상세 에러 노출
catch (error) {
  return { error: error.message, stack: error.stack };
}

// 안전: 일반화된 메시지
catch (error) {
  logger.error('Vote submission failed', { error, voterId });
  return { error: 'An error occurred. Please try again.' };
}
```

### 5.2 저장 데이터 보안

| 위험도 | 취약점 | 설명 |
|--------|--------|------|
| **Medium** | 평문 전화번호 저장 | 데이터 유출 시 개인정보 노출 |
| **Low** | 백업 암호화 미적용 | DB 백업 파일 탈취 위험 |

---

## 6. OWASP Top 10 (2021) 관점 검토

| 순위 | 취약점 유형 | 본 시스템 관련성 | 위험도 |
|------|------------|-----------------|--------|
| A01 | Broken Access Control | IDOR, 권한 상승, 중복 투표 | **Critical** |
| A02 | Cryptographic Failures | SMS 토큰 약함, JWT 알고리즘 | **High** |
| A03 | Injection | SQL Injection (Raw Query 시) | **Medium** |
| A04 | Insecure Design | 익명성 보장 설계 결함 | **High** |
| A05 | Security Misconfiguration | CORS, 에러 노출, 디버그 모드 | **Medium** |
| A06 | Vulnerable Components | npm 의존성 취약점 | **Medium** |
| A07 | Auth Failures | SMS 브루트포스, 세션 관리 | **High** |
| A08 | Data Integrity Failures | 집계 무결성 검증 부재 | **High** |
| A09 | Security Logging Failures | 감사 로그 미흡 | **Medium** |
| A10 | SSRF | 외부 URL 처리 시 (해당 시 주의) | **Low** |

---

## 7. 우선순위별 대응 권장사항

### Phase 1: 즉시 조치 (Critical/High)

1. **SMS 토큰 보안 강화**
   - 8자리 영숫자 토큰
   - 전화번호당 5회 제한/시간
   - 토큰 사용 즉시 무효화

2. **Race Condition 방지**
   ```sql
   -- DB 레벨 제약조건
   UNIQUE (voter_id, election_id) ON ballot
   ```

3. **익명성 보장 강화**
   - ballot_id는 UUID v4 사용
   - vote 테이블에 timestamp 제거
   - 투표 저장 시 랜덤 지연 (0-5초)

4. **JWT 보안**
   - 알고리즘 명시적 지정
   - httpOnly 쿠키 사용 권장

### Phase 2: 중기 조치 (Medium)

5. **API 보안**
   - 모든 엔드포인트 인가 검사
   - 응답 데이터 최소화
   - Rate limiting 전역 적용

6. **로깅 분리**
   - 인증 로그와 투표 로그 분리
   - 투표 관련 로그에서 식별정보 제거

7. **데이터 암호화**
   - 전화번호 해시 저장 (SHA-256 + salt)
   - DB 연결 TLS 필수

### Phase 3: 장기 조치 (Low)

8. **감사 및 모니터링**
   - 비정상 패턴 탐지
   - 집계 무결성 검증 (체크섬)

9. **침투 테스트**
   - 정식 운영 전 외부 보안 감사

---

## 8. 보안 체크리스트

```
[ ] SMS 토큰 브루트포스 방지 (전화번호당 제한)
[ ] JWT 알고리즘 고정 (HS256 only)
[ ] ballot 테이블 UNIQUE 제약조건
[ ] UUID v4 사용 (순차 ID 대신)
[ ] vote 테이블 timestamp 제거
[ ] 서버 로그에서 투표 내용 제외
[ ] 모든 API 인가 검사
[ ] Raw Query 사용 금지
[ ] 에러 메시지 일반화
[ ] HTTPS 강제
[ ] CORS 설정 검토
[ ] 의존성 취약점 스캔 (npm audit)
```

---

## 결론

본 전자투표 시스템은 MVP 단계이지만, **비밀투표 보장**과 **투표 무결성**이라는 핵심 요구사항을 충족하기 위해 위에서 식별된 취약점들을 반드시 해결해야 합니다.

특히 **Timing Correlation을 통한 익명성 침해**와 **Race Condition을 통한 중복 투표**는 시스템의 근본적인 신뢰성을 훼손할 수 있으므로 최우선으로 대응해야 합니다.
