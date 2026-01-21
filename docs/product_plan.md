# Electronic Voting Demo – Product & Implementation Plan (SSOT)

Author: _(작성자 이름 기재)_
Version: v0.1
Last update: 2026-01-18

> 이 문서는 `docs/`의 SSOT(단일 기준 문서)다. 구현/피드백/개선 문서는 이 문서를 보조한다.

---

## 1. 목적(Purpose)

본 문서의 목적은 대의원/대표 선출 등 조직 내 의사결정에서 활용 가능한 **전자투표 시스템의 데모 버전(MVP)** 개발을 위한 제품 정의 및 구현 계획을 정리하는 것이다.  
데모의 1차 목표는 다음과 같다:

- 실제 투표 시나리오 기반 기능 검증
- UI/UX 및 집계 로직 검증
- 익명성(비밀투표), 인증, 중복방지 구현 검증
- 결과 보고서 포맷 탐색
- 향후 제품화/유료화 시 개념 검증

---

## 2. 타겟 시나리오(Target Scenario)

데모는 아래와 같은 현실적 케이스를 기준으로 설계한다.

- 선거 대상: 대의원 선출
- 유권자 규모: 약 300명
- 후보자 수: 약 50명
- 투표 방식: 복수 선택 (최대 5명)
- 인증 방식: SMS 인증
- 비밀투표: 제공
- 집계 방식: 단순 득표 합산
- 결과물: 투표율 + 득표 결과 + PDF/CSV

특징적으로, 본 시나리오는 시장에서 수요가 높은 유형이며 기존 설문조사 도구로 대체 불가하다.

---

## 3. 기능 정의 (Feature Definition)

### 3.1 필수 기능 (MVP Scope)

| 기능        | 설명                                          |
| ----------- | --------------------------------------------- |
| 명부 업로드 | CSV 기반 유권자 리스트 업로드 (이름/전화번호) |
| SMS 인증    | 1회용 토큰 방식 / 중복 인증 방지              |
| 1인 1표     | 선택 제출 후 토큰 폐기                        |
| 복수 선택   | 최대 5명 선택 가능                            |
| 후보 UI     | 후보 목록/검색/선택/해제 제공                 |
| 비밀투표    | 클라이언트 암호화 + 투표자-내용 분리 저장     |
| 집계        | 득표수 산출                                   |
| 투표율 산출 | (투표자 수 / 전체 유권자 수)                  |
| 결과 Export | CSV/JSON                                      |
| 관리자 패널 | 투표 설정, 명부 업로드, 진행상태 조회         |

### 3.2 추가 기능 (Nice to Have)

| 기능           | 설명                        |
| -------------- | --------------------------- |
| 사진/정보 제공 | 후보 프로필                 |
| 하이브리드 QR  | 현장 QR 인증 후 온라인 투표 |
| 스케줄링       | 시작/종료 시간 설정         |
| PDF 보고서     | 정관/총회용 결과 보고       |
| 참관 모드      | 별도 읽기 전용 URL          |
| 감사 로그      | 오류/중복/시도 기록         |

데모 단계에서는 필수 기능 중심으로 구현.

---

## 4. 도메인 모델 (Domain Model)

### 4.1 엔티티 모델

```
// 핵심 엔티티
Election(
  id, title, description,
  max_select, min_select,
  start_at, end_at, status,
  public_key,              // 투표 암호화용
  created_by, created_at
)

Candidate(
  id, election_id,
  name, photo_url, description,
  display_order
)

Voter(id, name, phone, created_at)

// 선거-유권자 매핑
VoterRegistration(
  id, election_id, voter_id,
  token, token_expires_at,
  verified_at, voted_at
)

// 암호화된 투표 (진행 중)
EncryptedBallot(
  id, election_id,
  encrypted_payload,       // 암호화된 candidate_ids
  nonce,
  created_at
)

// 투표 완료 증빙 (추적용)
VoteReceipt(
  id, election_id, voter_id,
  submitted_at
)

// 복호화된 투표 (집계 후 생성)
Ballot(id, election_id, created_at)
Vote(id, ballot_id, candidate_id)

// 관리
Admin(id, email, password_hash, role, created_at)
AuditLog(id, election_id, action, actor_type, actor_id, details, created_at)
```

### 4.2 비밀투표 보장 방식 (시간 지연 집계)

**핵심 원리**: 투표 내용은 클라이언트에서 암호화 → 서버는 평문을 볼 수 없음 → 투표 종료 후 일괄 복호화

**테이블 분리 전략**:
- `VoteReceipt`: 누가 투표했는지 기록 (중복 방지용)
- `EncryptedBallot`: 무엇을 선택했는지 (암호화 상태, voter 정보 없음)
- 두 테이블 간 연결고리 없음 → 비밀투표 보장

### 4.3 제약조건

| 제약 | 설명 |
|------|------|
| `VoterRegistration(election_id, voter_id)` UNIQUE | 중복 등록 방지 |
| `VoteReceipt(election_id, voter_id)` UNIQUE | 재투표 방지 |
| `EncryptedBallot`에 voter 정보 없음 | 비밀투표 보장 |
| 집계 전 `Ballot`, `Vote` 비어있음 | 조기 집계 불가 |
| `max_select` 검증 | 클라이언트 + 집계 시 이중 검증 |

---

## 5. 시스템 구성 (System Architecture)

### 5.1 기술 스택 (현재 결정)

- Frontend: **Next.js**
- Voting Backend: **별도 API 서버(Node.js)**
- DB: **PostgreSQL (Supabase)**
- Auth(유권자): **SMS + 1회용 토큰**
- Deploy: **Vercel(Frontend) + 별도 런타임(Railway/Fly 등) + Supabase(DB)**
- Export: **CSV (MVP)**
- Monitoring: **Log + Rate limiting (필수)**

### 5.2 아키텍처 개략

```text
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
│  Next.js (Vercel)                                           │
│  - 투표 UI + Web Crypto API (클라이언트 암호화)              │
│  - 관리자 대시보드                                           │
└─────────────────────┬───────────────────────────────────────┘
                      │ HTTPS
┌─────────────────────▼───────────────────────────────────────┐
│                     Backend API                              │
│  Next.js API Routes or NestJS                               │
│  - 인증 (SMS 토큰)                                          │
│  - 투표 제출 (암호화된 상태로 저장)                          │
│  - 집계 트리거 (종료 후)                                     │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────┐
│                    PostgreSQL (Supabase)                     │
│  - 유권자, 후보, 선거 데이터                                 │
│  - 암호화된 투표 저장                                        │
│  - RLS (Row Level Security) 적용                            │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                    External Services                         │
│  - SMS: Twilio / NHN Cloud / 네이버 클라우드                 │
│  - PDF: pdf-lib (서버사이드)                                 │
└─────────────────────────────────────────────────────────────┘
```

**배포 구성**

| 컴포넌트 | 서비스 | 이유 |
|---------|--------|------|
| Frontend | Vercel | Next.js 최적화 |
| Voting Backend | Railway/Fly 등 | 투표 도메인 독립 운영 |
| Database | Supabase | PostgreSQL + RLS |
| SMS | TBD (인터페이스만 정의) | 비용 비교 후 결정 |

**암호화 방식(비밀투표 핵심, 하이브리드)**

목표: 서버/DB 운영자가 평문을 절대 볼 수 없게 한다.

- Payload 암호화: **AES-256-GCM**
- 키 래핑(대칭키 보호): **Public key 기반(예: RSA-OAEP)**
- 저장 형태(예시):
  - `encrypted_payload`: AES-GCM으로 암호화된 candidate_ids
  - `iv`: AES-GCM IV
  - `wrapped_key`: public key로 래핑된 AES 키
- 키 관리:
  - `public_key`는 DB에 저장(투표자 UI가 사용)
  - `private_key`는 **관리자가 오프라인 보관** (서버/DB에 저장 금지)
- 클라이언트 암호화: Web Crypto API 사용

### 5.2.1 투표 제출 플로우

```text
[유권자 브라우저]
1. SMS 인증 → 토큰 발급
2. 투표 페이지 접속, 후보 선택 (최대 5명)
3. Election.public_key로 candidate_ids 암호화 (Web Crypto)
4. POST /api/vote { encrypted_payload, nonce }

[서버]
5. VoterRegistration 확인
   - token 유효?
   - verified_at 있음?
   - voted_at 없음?
6. 트랜잭션 시작:
   - EncryptedBallot 저장 (voter 정보 없음)
   - VoteReceipt 저장 (voter_id 있음, 내용 없음)
   - VoterRegistration.voted_at 업데이트
7. 트랜잭션 커밋
8. 응답: 투표 완료 + receipt_id
```

### 5.2.2 집계 플로우 (MVP: 관리자 로컬 집계)

```text
[관리자]
1. 투표 종료 시간 경과 확인
2. (UI/툴) EncryptedBallot 원장 다운로드
3. private_key를 로컬에서만 사용해 복호화 + 검증
   - 유효: candidate_ids 추출
   - 무효: invalid 목록/사유 기록
4. 로컬에서 득표 집계 (GROUP BY candidate_id)
5. 결과 데이터에 대해 result_hash 생성
6. 서버에 결과 업로드
   - POST /api/admin/elections/{id}/results
   - payload: { results, turnout, invalid_summary, result_hash }

[서버]
7. 검증: Election.status == 'closed', end_at < now
8. result_hash + results 저장
9. 결과 조회/CSV export 제공
```

> 서버는 private_key를 받지 않는다. 즉, 서버/DB 운영자는 평문 투표를 복호화할 수 없다.

### 5.2.3 SMS 인증 플로우

```text
[유권자]
1. 전화번호 입력
2. POST /api/auth/request { phone }

[서버]
3. VoterRegistration 조회 (election_id + phone)
   - 없으면: 에러 "명부에 없음"
   - voted_at 있으면: 에러 "이미 투표함"
4. 6자리 토큰 생성, 5분 만료
5. SMS 발송
6. VoterRegistration.token, token_expires_at 업데이트

[유권자]
7. 토큰 입력
8. POST /api/auth/verify { phone, token }

[서버]
9. 토큰 검증 (일치 + 미만료)
10. VoterRegistration.verified_at 업데이트
11. 세션/JWT 발급
```

### 5.3 보안 고려사항

#### 5.3.1 비밀투표 보장

| 위협 | 대응 |
|------|------|
| 서버가 투표 내용 열람 | 클라이언트 암호화 필수, 서버는 평문 접근 불가 |
| DB 관리자가 투표 추적 | `EncryptedBallot`에 voter 정보 없음, 연결고리 없음 |
| 투표 시점으로 추적 | `created_at` 정밀도 낮춤 (초 단위만), 랜덤 딜레이 고려 |

#### 5.3.2 인증 및 접근 제어

| 항목 | 구현 |
|------|------|
| SMS 발송 제한 | IP당 10회/시간, 전화번호당 3회/시간 |
| 토큰 시도 제한 | 5회 실패 시 10분 잠금 |
| 세션 관리 | JWT 30분 만료, 투표 완료 시 즉시 폐기 |
| 관리자 인증 | 별도 Admin 테이블, 강화된 비밀번호 정책 |

#### 5.3.3 네트워크 및 인프라

- HTTPS only (HTTP 리다이렉트)
- Supabase RLS로 데이터 접근 제한
- API Rate limiting (전체)
- 민감 정보 로깅 금지 (토큰, 전화번호 마스킹)

#### 5.3.4 감사 로그

모든 주요 액션 기록:

```text
- 선거 생성/수정/삭제
- 명부 업로드
- SMS 발송 요청
- 인증 성공/실패
- 투표 제출
- 집계 시작/완료
- 결과 조회/다운로드
```

### 5.4 집계 무결성

#### 5.4.1 집계 전 검증

```text
1. EncryptedBallot 개수 == VoteReceipt 개수
   - 불일치 시: 집계 중단, 관리자 알림

2. Election.status == 'closed' && end_at < now
   - 미충족 시: 집계 거부

3. 이미 집계된 선거인지 확인
   - Ballot 테이블에 레코드 있으면: 재집계 불가 (별도 플래그로 허용 가능)
```

#### 5.4.2 복호화 처리

```text
각 EncryptedBallot에 대해:
1. 복호화 시도
2. 성공: candidate_ids 추출
   - max_select 초과 검증
   - 유효한 candidate_id인지 검증
   - 통과: Ballot + Vote 생성
   - 실패: 무효표 처리 (별도 테이블)
3. 실패:
   - InvalidBallot 테이블에 격리
   - 에러 상세 로깅
   - 집계 계속 진행 (전체 중단 X)
```

#### 5.4.3 결과 검증

```text
집계 완료 후:
1. SUM(votes per candidate) == 총 유효 투표수 * max_select (최대)
2. 결과 데이터 해시 생성 및 저장
3. 집계 로그 (무효표 수, 처리 시간 등) 기록
```

#### 5.4.4 감사 가능성

- 집계 결과 해시: 나중에 재검증 가능
- 무효표 목록: 원인별 분류 조회 가능
- 타임스탬프: 모든 단계별 시간 기록

---

## 6. 구현 단계 (Implementation Phases)

### Phase 1: 기반 구축

**범위**: DB 스키마 + 기본 API

| 태스크 | 상세 |
|--------|------|
| DB 스키마 생성 | 모든 테이블 + 인덱스 + RLS 정책 |
| Admin CRUD | 관리자 계정 관리 |
| Election CRUD | 선거 생성/수정/조회 |
| Candidate CRUD | 후보 등록/수정 |
| 명부 업로드 | CSV 파싱 → VoterRegistration 생성 |

**산출물**: 관리자가 선거를 생성하고 명부를 업로드할 수 있음

### Phase 2: SMS 인증

**범위**: 유권자 인증 플로우

| 태스크 | 상세 |
|--------|------|
| SMS 인터페이스 정의 | Provider 추상화 (Twilio, NHN 등) |
| 토큰 발급 API | /api/auth/request |
| 토큰 검증 API | /api/auth/verify |
| Rate limiting | IP/전화번호별 제한 |
| 세션/JWT 발급 | 인증 후 토큰 발급 |

**산출물**: 유권자가 SMS로 본인 인증 가능

### Phase 3: 암호화 투표

**범위**: 투표 제출 (클라이언트 + 서버)

| 태스크 | 상세 |
|--------|------|
| 키페어 생성 | 선거 생성 시 public/private 키 생성 |
| 클라이언트 암호화 | Web Crypto API로 candidate_ids 암호화 |
| 투표 제출 API | /api/vote (암호화된 payload 저장) |
| 중복 투표 방지 | VoteReceipt로 1인 1표 보장 |
| 투표 UI | 후보 목록, 선택, 제출 화면 |

**산출물**: 유권자가 비밀투표로 투표 제출 가능

### Phase 4: 복호화 + 집계

**범위**: 투표 종료 후 집계 로직

| 태스크 | 상세 |
|--------|------|
| 집계 트리거 API | /api/admin/tally (private_key 필요) |
| 복호화 로직 | EncryptedBallot → Ballot + Vote |
| 무효표 처리 | 격리 + 로깅 |
| 득표 집계 | GROUP BY 쿼리 |
| 결과 저장 | 해시 + 상세 로그 |

**산출물**: 관리자가 투표 종료 후 결과 집계 가능

### Phase 5: 관리자 UI + Export

**범위**: 대시보드 및 결과 내보내기

| 태스크 | 상세 |
|--------|------|
| 관리자 대시보드 | 선거 목록, 상태, 투표율 |
| 실시간 투표율 | VoteReceipt 기반 (내용 아님) |
| 결과 화면 | 득표 그래프, 순위 |
| CSV Export | 결과 데이터 다운로드 |
| PDF Export | 공식 결과 보고서 |

**산출물**: 관리자가 결과를 조회하고 내보내기 가능

### Phase 6: 테스트 + 보안 점검

**범위**: QA 및 보안 검증

| 태스크 | 상세 |
|--------|------|
| 단위 테스트 | 핵심 로직 (암호화, 집계) |
| 통합 테스트 | 전체 플로우 E2E |
| 부하 테스트 | 300명 동시 투표 시뮬레이션 |
| 보안 점검 | OWASP Top 10 체크리스트 |
| 비밀투표 검증 | DB에서 투표 추적 불가능 확인 |

**산출물**: 프로덕션 배포 준비 완료

---

## 7. 리스크 및 완화 방안

| 리스크 | 영향 | 완화 방안 |
|--------|------|----------|
| private_key 분실 | 집계 불가 | 키 백업 가이드, 분할 키 고려 |
| SMS 비용 폭주 | 예산 초과 | Rate limiting + 알림 |
| 동시 접속 폭주 | 서비스 다운 | Vercel 자동 스케일링, DB 커넥션 풀 |
| 복호화 실패 다수 | 무효표 과다 | 클라이언트 암호화 철저 테스트 |
| 브라우저 호환성 | 암호화 실패 | Web Crypto 지원 브라우저 명시 |

---

## 8. 향후 확장 고려사항

- **분할 키 (Threshold cryptography)**: 다수 관리자가 각자 키 조각 보유
- **블록체인 앵커링**: 결과 해시를 블록체인에 기록
- **실시간 집계**: 동형암호 (복잡도 높음, MVP 제외)
- **다양한 투표 방식**: 순위 선택, 가중치 투표 등
- **하이브리드 QR**: 현장 + 온라인 통합
