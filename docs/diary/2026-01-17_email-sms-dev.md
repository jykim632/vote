# 2026-01-17 이메일/SMS 발송 및 개발편의 기능

## 작업 내용

### 1. Brevo 이메일 발송 연동
- SendGrid → Brevo로 변경 (사용자가 Brevo API 키 보유)
- `@getbrevo/brevo` SDK 설치
- `src/lib/email.ts` 전체 재작성
  - 개발모드: 콘솔 출력
  - 프로덕션: Brevo API로 실제 발송
  - HTML 이메일 템플릿 추가

### 2. SMS 인증 개발모드 우회
- 문제: SMS 발송이 안 되어 투표 화면 테스트 불가
- 해결: 개발모드에서 토큰 자동 반환 + 자동 인증
  - `auth/request` API에서 `dev_token` 반환
  - `VoteClient`에서 `dev_token` 있으면 바로 verify 호출
  - 전화번호 입력 → 바로 투표 화면

### 3. API 에러 응답 버그 수정
- `VoteClient.tsx`에서 `error.message` → `error.error`로 수정
- API는 `{ error: '...' }` 형태로 반환하는데 프론트에서 잘못 읽고 있었음

## 왜 했는지
- 이메일 인증: 회원가입 플로우 완성
- SMS 우회: 개발 중 투표 UI/UX 테스트 필요
- 버그 수정: "SMS 발송 실패" 메시지가 제대로 표시 안 됨

## 결정된 내용

| 항목 | 결정 |
|------|------|
| 이메일 서비스 | Brevo (구 Sendinblue) |
| 개발모드 구분 | `NODE_ENV === 'production'` |
| SMS 개발 우회 | `dev_token` 반환 → 자동 인증 |

## 변경 파일

```
src/lib/email.ts                    # Brevo SDK 연동
src/app/api/vote/.../auth/request/route.ts  # dev_token 반환
src/app/vote/.../_components/VoteClient.tsx # 자동 인증 + 버그 수정
scripts/test-email.ts               # 이메일 발송 테스트 스크립트
.env.example                        # Brevo 환경변수 추가
```

## 환경변수

```env
# Brevo (이메일)
BREVO_API_KEY=xkeysib-xxxx
BREVO_FROM_EMAIL=votbox@votebox.cloud
BREVO_FROM_NAME=Vote Box
```

## 테스트 방법

### 이메일 발송 테스트
```bash
npx tsx --env-file=.env scripts/test-email.ts <이메일주소>
```

### 투표 플로우 테스트 (개발모드)
1. `pnpm dev`
2. 투표 페이지 접속
3. 전화번호 입력 → 자동으로 투표 화면 이동

## 남은 것
- [ ] 실제 SMS 발송 연동 (Twilio, 알리고 등)
- [ ] 비밀번호 재설정 이메일

## 난이도
- 쉬움. SDK 문서 보고 연동하는 수준

## 발견
- Brevo API 키는 `xkeysib-`로 시작 (SendGrid는 `SG.`)
- `@getbrevo/brevo` SDK의 인증 방식이 좀 특이함 (`(api as any).authentications.apiKey.apiKey = key`)
