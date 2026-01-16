# 전자 투표 시스템 백엔드 아키텍처 검토

## 1. Context & Assumptions

- **가정 사항:**
  - 단일 서버 배포 환경 (모놀리식 NestJS 애플리케이션)
  - 동시 투표자 수는 수백~수천 명 규모 (대규모 국가 선거 수준 아님)
  - PostgreSQL 단일 인스턴스 운영
  - SMS 발송은 외부 API 의존 (Solapi/NHN Cloud)
  - 투표 결과는 실시간 집계보다 선거 종료 후 집계 우선

- **명시적으로 다루지 않는 범위:**
  - 프론트엔드 구현
  - 인프라/DevOps 세부 사항
  - 로드밸런싱/멀티 인스턴스 배포
  - 감사 로그 상세 설계

---

## 2. Data Model (Conceptual) - 검토 및 개선안

### 현재 모델 분석

```
Entity: Admin
  - id: UUID
  - email: string (unique)
  - passwordHash: string
  - createdAt: timestamp

Entity: Election
  - id: UUID
  - adminId: FK -> Admin
  - title: string
  - description: text
  - startAt: timestamp
  - endAt: timestamp
  - status: 'draft' | 'active' | 'closed'
  - createdAt: timestamp

Entity: Candidate
  - id: UUID
  - electionId: FK -> Election
  - name: string
  - description: text
  - displayOrder: number

Entity: Voter
  - id: UUID
  - electionId: FK -> Election
  - phone: string
  - name: string
  - isEligible: boolean

Entity: SmsToken
  - id: UUID
  - voterId: FK -> Voter
  - code: string (6자리)
  - expiresAt: timestamp
  - verified: boolean
  - attempts: number

Entity: Ballot (투표권 - 중복 방지용)
  - id: UUID
  - electionId: FK -> Election
  - voterId: FK -> Voter (unique per election)
  - issuedAt: timestamp

Entity: Vote (실제 투표 내용 - 비밀 보장)
  - id: UUID
  - ballotId: FK -> Ballot
  - candidateId: FK -> Candidate
  - submittedAt: timestamp
```

### 주요 검토 의견

**긍정적 측면:**
- Ballot/Vote 분리 설계는 비밀투표의 핵심 원칙을 잘 반영함
- 도메인 모델이 명확하고 이해하기 쉬움

**개선 권장 사항:**

```
Entity: Ballot (개선안)
  - id: UUID
  - electionId: FK -> Election
  - voterId: FK -> Voter
  - hasVoted: boolean (default: false)  -- 추가 권장
  - issuedAt: timestamp
  - UNIQUE CONSTRAINT: (electionId, voterId)

Entity: Vote (개선안)
  - id: UUID
  - electionId: FK -> Election  -- 추가 권장 (집계 쿼리 최적화)
  - ballotId: FK -> Ballot (unique)
  - candidateId: FK -> Candidate
  - submittedAt: timestamp
```

---

## 3. API Contracts - 검토 및 개선안

### 관리자 인증
```
POST /api/auth/login
- 관리자 로그인
Request: { email, password }
Response: { accessToken, expiresIn }

POST /api/auth/refresh
- 토큰 갱신
Request: { refreshToken }
Response: { accessToken, expiresIn }
```

### 선거 관리
```
POST /api/elections
- 선거 생성
Request: { title, description, startAt, endAt }
Response: { id, title, status: 'draft', ... }

GET /api/elections/{id}
- 선거 상세 조회
Response: { id, title, candidates: [...], voterCount, votedCount, ... }

PATCH /api/elections/{id}/status
- 선거 상태 변경 (draft -> active -> closed)
Request: { status: 'active' | 'closed' }
Response: { id, status, ... }

POST /api/elections/{id}/candidates
- 후보 등록
Request: { name, description, displayOrder }
Response: { id, name, ... }

POST /api/elections/{id}/voters
- 유권자 등록 (단일)
Request: { phone, name }
Response: { id, phone, name }

POST /api/elections/{id}/voters/bulk
- 유권자 일괄 등록
Request: { voters: [{ phone, name }, ...] }
Response: { created: number, duplicates: number, errors: [...] }
```

### 투표 프로세스
```
POST /api/vote/request-token
- SMS 인증 요청
Request: { electionId, phone }
Response: { message: "인증번호가 발송되었습니다", expiresIn: 180 }
- Rate limit: 동일 번호 60초 내 재요청 차단

POST /api/vote/verify-token
- SMS 인증 확인
Request: { electionId, phone, code }
Response: { votingToken, election: { title, candidates: [...] } }
- votingToken: 10분 유효, 1회용

POST /api/vote/submit
- 투표 제출
Headers: { Authorization: Bearer <votingToken> }
Request: { candidateId }
Response: { success: true, message: "투표가 완료되었습니다" }
```

### 결과 조회
```
GET /api/elections/{id}/results
- 투표 결과 조회 (선거 종료 후)
Response: {
  election: { id, title, status },
  totalVoters: number,
  totalVotes: number,
  turnout: "75.3%",
  results: [
    { candidateId, candidateName, voteCount, percentage }
  ]
}
```

---

## 4. System Behavior / Flows (High-level)

### 투표 프로세스 플로우

```
1. 유권자가 선거 페이지 접속 → 전화번호 입력

2. POST /api/vote/request-token
   → Voter 테이블에서 전화번호 확인 (isEligible 체크)
   → SmsToken 생성 (6자리, 3분 만료)
   → SMS API 호출 (비동기 권장)
   → 응답 반환

3. POST /api/vote/verify-token
   → SmsToken 검증 (만료, 시도 횟수 체크)
   → Ballot 테이블 확인 (기투표 여부)
   → votingToken(JWT) 발급 (voterId, electionId 포함, 10분 만료)

4. POST /api/vote/submit
   → votingToken 검증
   → Transaction 시작:
     a. Ballot INSERT (voterId + electionId unique 제약으로 중복 방지)
     b. Vote INSERT (ballotId + candidateId)
   → Transaction 커밋
   → 응답 반환

5. 선거 종료 후 결과 집계
   → Vote 테이블에서 candidateId별 COUNT
   → Voter 정보 JOIN 없이 집계
```

### 비밀투표 보장 메커니즘

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Voter     │────▶│   Ballot    │────▶│    Vote     │
│ (신원정보)   │     │ (투표권)     │     │ (선택내용)   │
└─────────────┘     └─────────────┘     └─────────────┘
       │                   │                   │
   phone, name      voterId (중복방지)    ballotId only
                                         (voterId 없음)
```

- 결과 집계 쿼리는 Vote + Candidate만 JOIN
- Voter 테이블과 직접 JOIN 경로 없음

---

## 5. Known Trade-offs / Open Questions

### 아키텍처 검증 결과

| 항목 | 평가 | 설명 |
|------|------|------|
| 비밀투표 설계 | 적절함 | Ballot/Vote 분리로 투표자-선택 연결 차단 |
| 중복 방지 | 적절함 | DB Unique 제약 활용 |
| API 구조 | 적절함 | RESTful 원칙 준수 |
| 확장성 | 보통 | 현재 규모에 적합, 대규모 시 추가 설계 필요 |

### 잠재적 병목 지점

1. **SMS 발송 지연**
   - 외부 API 호출 시 응답 지연 가능
   - 권장: 비동기 처리 (Queue 또는 Background Job)

2. **투표 마감 직전 트래픽 집중**
   - 동시 투표 요청 급증 시 DB 부하
   - 권장: Connection Pool 적절히 설정, 인덱스 최적화

3. **SmsToken 테이블 비대화**
   - 만료된 토큰 누적
   - 권장: 주기적 정리 스케줄러 (Cron Job)

### 보안 관련 개선 제안

```
1. Rate Limiting 강화
   - SMS 요청: IP당 분당 5회, 전화번호당 하루 10회
   - 투표 제출: votingToken 1회 사용 후 즉시 무효화

2. SmsToken 시도 횟수 제한
   - 5회 실패 시 해당 전화번호 30분 차단

3. 감사 로그 (Audit Log)
   - 투표 제출 시: timestamp, IP, User-Agent 기록
   - 별도 테이블에 저장 (Vote 테이블과 분리)
```

### 개선 제안 요약

| 우선순위 | 항목 | 설명 |
|----------|------|------|
| 높음 | Vote에 electionId 추가 | 집계 쿼리 최적화 |
| 높음 | SMS 발송 비동기 처리 | 응답 지연 방지 |
| 중간 | votingToken 1회성 처리 | Redis 또는 DB에 사용 여부 기록 |
| 중간 | 감사 로그 테이블 추가 | 분쟁 대비, 비밀투표와 분리 |
| 낮음 | SmsToken 정리 스케줄러 | 테이블 비대화 방지 |

### PM/이해관계자에게 확인 필요한 사항

1. **무효표 처리**: 기권 옵션 제공 여부?
2. **투표 취소/재투표**: 허용 여부? (현재 설계는 1회 제출 후 변경 불가)
3. **결과 공개 시점**: 선거 종료 즉시 자동 공개? 관리자 수동 공개?
4. **유권자 알림**: 투표 완료 확인 SMS 발송 필요 여부?
5. **다중 선거 참여**: 한 유권자가 여러 선거에 등록될 수 있는지?

---

## 결론

현재 설계는 중소 규모 전자 투표 시스템에 적합하며, 비밀투표 원칙을 잘 준수하고 있습니다. 위에서 제안한 개선 사항 중 우선순위 '높음' 항목을 구현 전에 반영하시기 바랍니다.
