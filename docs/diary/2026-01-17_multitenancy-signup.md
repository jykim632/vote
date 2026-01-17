# 2026-01-17 멀티테넌시 + 회원가입 구현

## 작업한 내용

### 멀티테넌시 (API 소유권 검증)
- `verifyElectionOwnership` 헬퍼 함수 생성
- 모든 admin 선거 API에 소유권 검증 적용
  - super_admin: 모든 선거 접근 가능
  - 일반 admin: 자신이 생성한 선거만 접근 가능
- 적용된 API: elections, candidates, voters, send-link

### 회원가입 플로우
- DB 마이그레이션: admins 테이블에 `email_verified`, `verification_token`, `verification_token_expires_at` 필드 추가
- 이메일 발송 유틸리티 (개발환경: 콘솔 출력)
- API 구현:
  - POST `/api/admin/register` - 회원가입
  - GET `/api/admin/verify-email` - 이메일 인증
  - POST `/api/admin/login` - 이메일 인증 체크 추가

### 프론트엔드
- `/admin/register` - 회원가입 페이지 (비밀번호 요구사항 실시간 표시)
- `/admin/verify-email` - 이메일 인증 결과 페이지
- 로그인 페이지에 회원가입 링크 추가

## 왜 했는지 (맥락)
- 기존 시스템은 단일 관리자만 가정하고 만들었음
- 누구나 가입해서 자신의 투표를 만들 수 있어야 하는 요구사항
- 하지만 다른 사람의 투표는 보이면 안 됨 → 멀티테넌시 필요
- super_admin은 전체 관리 목적으로 모든 선거 조회 가능해야 함

## 논의/고민
- 소유권 검증을 미들웨어로 할지, 각 API에서 할지
  - API마다 필요한 검증이 조금씩 다름 (status 체크 등)
  - 헬퍼 함수로 만들어서 각 API에서 호출하는 방식 선택
- 이메일 인증 토큰을 별도 테이블로 할지, admins에 넣을지
  - 단순성 우선, admins 테이블에 직접 추가

## 결정된 내용
- 소유권 검증은 `verifyElectionOwnership` 헬퍼 함수 사용
- 이메일 인증 토큰 만료시간: 24시간
- 비밀번호 요구사항: 8자 이상, 대문자/소문자/숫자 포함
- 개발환경 이메일 발송은 콘솔 출력으로 대체

## 느낀 점/난이도/발견
- 기존 API들을 일괄 수정하는 작업이라 파일 수가 많았음 (10개 이상)
- Next.js 16에서 `useSearchParams` 사용 시 Suspense boundary 필수
- 기존 코드 패턴(SMS 발송)을 따라가니 이메일 발송 구현이 간단했음

## 남은 것/미정
- [ ] 실제 이메일 발송 서비스 연동 (Resend, AWS SES 등)
- [ ] 인증 메일 재발송 기능
- [ ] 비밀번호 찾기/재설정 기능
- [ ] E2E 테스트 작성

## 다음 액션
1. 로컬에서 회원가입 → 인증 → 로그인 플로우 수동 테스트
2. 멀티테넌시 테스트 (관리자 A/B로 교차 접근 테스트)
3. 실제 이메일 서비스 연동 검토

## 서랍메모
- 이메일 서비스 후보: Resend (개발자 친화적), AWS SES (대량 발송 시 저렴)
- 나중에 조직(organization) 개념이 필요해질 수 있음 (팀 단위 관리)

---

## 변경된 파일 목록

### 신규 생성
- `supabase/migrations/00003_admin_email_verification.sql`
- `src/lib/auth/ownership.ts`
- `src/lib/email.ts`
- `src/app/api/admin/register/route.ts`
- `src/app/api/admin/verify-email/route.ts`
- `src/app/admin/register/page.tsx`
- `src/app/admin/verify-email/page.tsx`

### 수정
- `src/types/database.ts` - admins 타입에 email 인증 필드 추가
- `src/app/api/admin/login/route.ts` - 이메일 인증 체크 추가
- `src/app/api/admin/elections/route.ts` - 목록 필터링
- `src/app/api/admin/elections/[id]/route.ts` - 소유권 검증
- `src/app/api/admin/elections/[id]/candidates/route.ts` - 소유권 검증
- `src/app/api/admin/elections/[id]/candidates/[candidateId]/route.ts` - 소유권 검증
- `src/app/api/admin/elections/[id]/voters/route.ts` - 소유권 검증
- `src/app/api/admin/elections/[id]/send-link/route.ts` - 소유권 검증
- `src/app/admin/login/page.tsx` - 회원가입 링크 추가
