# 전자투표 시스템 기술적 개선 사항

> 최종 업데이트: 2026-01-18

- SSOT: `docs/product_plan.md`
- 문서 인덱스: `docs/README.md`

이 문서는 “현재 구현 ↔ SSOT 설계” 사이의 갭과 우선순위를 정리한다.

## 개요

본 문서는 전자투표 MVP의 기술적 개선 사항을 우선순위별로 정리한다.

---

## 🔴 Critical (즉시 해결 필요)

### 1. 트랜잭션 원자성 부재

**위치**: `src/app/api/vote/[electionId]/submit/route.ts`

**현황**:
```
1. encrypted_ballots INSERT
2. vote_receipts INSERT  ← 여기서 실패하면?
3. voter_registrations UPDATE
```
- 3개 테이블 순차 업데이트, 중간 실패 시 데이터 불일치
- 예: ballot은 저장됐는데 receipt 없음 → 중복 투표 가능

**영향**: 투표 무결성 훼손, 법적 분쟁 가능

**해결안**:
- Supabase RPC 또는 PostgreSQL stored procedure로 원자적 처리
- 또는 Supabase Edge Function에서 트랜잭션 래핑

---

### 2. Rate Limiting 미구현

**위치**: `src/app/api/vote/[electionId]/auth/request/route.ts`

**현황**:
- SMS 발송 요청에 제한 없음
- 동일 번호로 무한 요청 가능
- 악의적 사용자가 SMS 비용 폭탄 가능

**영향**:
- SMS 비용 폭증 (건당 ~20원 × 무제한)
- 서비스 거부 공격 취약

**해결안**:
- Redis 기반 sliding window rate limiter
- 번호당 3회/시간, IP당 10회/시간
- Upstash Redis 또는 Vercel KV 활용

---

### 3. 투표 암호화 미구현

**위치**: `src/app/api/vote/[electionId]/submit/route.ts:89`

**현황**:
```typescript
// TODO: 실제로는 암호화된 payload 저장
const encryptedPayload = JSON.stringify(candidate_ids)  // 평문!
```
- DB 관리자가 투표 내용 열람 가능
- 비밀투표 원칙 위반

**영향**: 선거 무효 사유, 법적 문제

**해결안**:
- Web Crypto API + election별 RSA 키페어
- 또는 tweetnacl / libsodium 라이브러리 활용
- 클라이언트에서 public key로 암호화, 집계 시 private key로 복호화

---

## 🟠 High (출시 전 해결 필요)

### 4. 동시성 제어 부재

**위치**: 투표 제출 로직

**현황**:
```typescript
// 1. SELECT로 voted_at 확인
const { data: registration } = await supabase.from('voter_registrations')...
// 2. 시간차 존재
// 3. INSERT vote_receipts
```
- SELECT와 INSERT 사이에 다른 요청이 끼어들 수 있음
- UNIQUE 제약으로 일부 방어되지만, 불필요한 에러 발생

**해결안**:
- SELECT FOR UPDATE 또는 Advisory Lock
- 또는 트랜잭션과 함께 해결

---

### 5. 선거 상태 자동 전환 없음

**현황**:
- `start_at`/`end_at` 설정해도 status가 자동으로 `open`/`closed` 안됨
- 관리자가 수동으로 상태 변경해야 함

**영향**: 운영 실수로 투표 기간 놓침

**해결안**:
- Supabase Edge Function 스케줄러
- 또는 PostgreSQL pg_cron 확장
- 또는 외부 cron 서비스 (Vercel Cron Jobs)

---

### 6. 집계(Tallying) 기능 미구현

**현황**:
- “관리자 로컬 집계 + 결과 업로드” 플로우로 SSOT가 정리됨 (`docs/product_plan.md`)
- 결과 업로드/조회 API 및 관리자 UI가 없음

**영향**: 투표는 받지만 결과 확인 불가

**해결안(SSOT 기준)**:
- 암호문 원장 다운로드 API (관리자 전용)
- 로컬 집계 UI(브라우저) 또는 오프라인 툴
- 결과 업로드 API (`/api/admin/elections/[id]/results`)
- 결과 조회/CSV Export API

---

## 🟡 Medium (개선 권장)

### 7. 에러 처리 불일치

**현황**:
- 어떤 곳은 `toast.error()`, 어떤 곳은 `setError()`
- API 에러 응답 포맷 불일치 (`error` vs `message`)

**해결안**:
- 표준 에러 응답 형식 정의
- 프론트엔드 에러 핸들링 유틸리티 통합

---

### 8. API 클라이언트 분산

**현황**:
- 각 컴포넌트에서 직접 `fetch()` 호출
- 중복 코드, 에러 처리 일관성 부족

**해결안**:
- 중앙화된 API 클라이언트 생성 (`lib/api.ts`)
- React Query 또는 SWR 도입 고려

---

### 9. 이미지 최적화 미적용

**현황**:
- `<img>` 태그 직접 사용
- next/image 미사용

**해결안**:
- `next/image` 컴포넌트로 교체
- 이미지 CDN 활용

---

### 10. NewElectionPage Zod 미적용

**현황**:
- 클라이언트 검증 없이 API 에러에 의존
- UX 저하

**해결안**:
- 폼 스키마 Zod로 정의
- react-hook-form과 연동

---

## 🟢 Low (나중에 해도 됨)

| 항목 | 설명 |
|------|------|
| 다국어(i18n) | 글로벌 확장 시 필요 |
| 다크모드 | 일부 구현됨, 완성 필요 |
| 테스트 코드 | 현재 전무, 최소 60% 커버리지 목표 |
| 모니터링/알림 | Sentry, Datadog 등 연동 |
| 접근성(a11y) | 스크린리더 지원 개선 |

---

## 구현 우선순위 로드맵

### Phase 1: 출시 차단 이슈 (1-2주)
1. Rate Limiting 구현
2. 투표 암호화 구현
3. 트랜잭션 원자성 확보

### Phase 2: 안정화 (2-4주)
4. 집계 기능 완성
5. 선거 상태 자동 전환
6. 동시성 제어

### Phase 3: 품질 개선 (1-2개월)
7. 테스트 코드 작성
8. 에러 처리 통합
9. API 클라이언트 정리
10. 이미지 최적화

### Phase 4: 확장 준비 (3개월+)
- 모니터링 구축
- 다국어 지원
- 성능 최적화

---

## 참고 자료

- [Supabase RPC 문서](https://supabase.com/docs/guides/database/functions)
- [Upstash Rate Limiting](https://upstash.com/blog/rate-limiting)
- [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)
