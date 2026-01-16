# 전자 투표 시스템 프론트엔드 구현 검토

## 1. 전체 평가

제안된 구조는 **실현 가능하고 적절**합니다. 기술 스택 선택이 합리적이며, 페이지 구조도 명확합니다.

---

## 2. 화면/컴포넌트 목록

### 투표자 흐름
```
/vote/[electionId]          → SmsVerificationPage
/vote/[electionId]/ballot   → BallotPage
/vote/[electionId]/complete → CompletePage
```

### 관리자 흐름
```
/admin/elections                    → ElectionListPage
/admin/elections/new                → ElectionCreatePage
/admin/elections/[id]/candidates    → CandidateManagePage
/admin/elections/[id]/voters        → VoterManagePage
/admin/elections/[id]/results       → ResultsPage
```

---

## 3. 컴포넌트 책임 정의

### 투표자 컴포넌트

| 컴포넌트 | 책임 |
|----------|------|
| **SmsVerification** | 전화번호 입력, SMS 발송 요청, 에러 표시 |
| **TokenInput** | 6자리 코드 입력, 자동 포커스 이동, 검증 요청 |
| **CandidateGrid** | 후보 목록 렌더링, 스크롤/필터 처리 |
| **CandidateCard** | 단일 후보 표시, 선택 토글, 선택 상태 시각화 |
| **SelectionCounter** | 현재 선택 수 표시, 최대치 도달 경고 |
| **SubmitConfirmModal** | 최종 확인, 선택 후보 요약, 제출 처리 |

### 관리자 컴포넌트

| 컴포넌트 | 책임 |
|----------|------|
| **ElectionCard** | 선거 요약 정보, 상태 뱃지, 액션 버튼 |
| **ElectionForm** | 선거 생성/수정 폼 |
| **CandidateTable** | 후보 CRUD, 순서 변경 |
| **VoterImportModal** | CSV 업로드, 미리보기, 검증 결과 표시 |
| **ResultsChart** | 득표 시각화 (막대 그래프) |
| **ExportButton** | CSV/PDF 다운로드 |

---

## 4. 상태 및 데이터 흐름

### Zustand 사용 범위 - 최소화 권장

```typescript
// /stores/ballot-store.ts
interface BallotStore {
  selectedCandidateIds: string[];
  toggle: (id: string) => void;
  clear: () => void;
  canSelect: () => boolean; // 5명 미만인지
}
```

**Zustand 사용처:**
- 투표 선택 상태 (ballot 페이지 내에서만)
- 인증 토큰 (메모리 유지 필요시)

**Server State는 fetch/SWR로 분리:**
```typescript
// 후보 목록, 선거 정보 등은 서버 데이터
// Next.js App Router의 서버 컴포넌트 또는 간단한 fetch 사용
```

### 데이터 흐름 다이어그램

```
[SMS 인증]
  ↓ 성공시 JWT/세션 쿠키 설정
[Ballot 페이지]
  ← 서버에서 후보 목록 fetch (서버 컴포넌트)
  ← Zustand로 선택 상태 관리 (클라이언트)
  ↓ 제출
[Complete 페이지]
  ← 영수증 번호 표시
```

---

## 5. 50명 후보 UI 처리 방안

### 권장 접근법: 가상화 없이 단순 그리드

50명은 가상 스크롤이 필요한 규모가 아닙니다.

```typescript
// /components/candidate-grid.tsx
interface CandidateGridProps {
  candidates: Candidate[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  maxSelection: number;
}
```

**레이아웃:**
```css
/* 반응형 그리드 */
.candidate-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
```

**모바일:** 1열, **태블릿:** 2열, **데스크톱:** 3-4열

### 검색/필터 추가 권장

```typescript
// 후보가 많으면 이름 검색 추가
const [search, setSearch] = useState("");
const filtered = candidates.filter(c =>
  c.name.includes(search)
);
```

---

## 6. 모바일 최적화 고려사항

### 터치 타겟

```css
/* 최소 44x44px 터치 영역 */
.candidate-card {
  min-height: 64px;
  padding: 16px;
}
```

### 선택 카운터 고정

```typescript
// /components/selection-footer.tsx
// 화면 하단 고정, 제출 버튼 포함
<footer className="fixed bottom-0 left-0 right-0 bg-white border-t p-4">
  <SelectionCounter current={3} max={5} />
  <Button onClick={openConfirmModal} disabled={current === 0}>
    투표하기
  </Button>
</footer>
```

### 6자리 코드 입력

```typescript
// 개별 input 대신 단일 input + 시각적 분리
// 복사-붙여넣기 지원 필수
<input
  type="text"
  inputMode="numeric"
  pattern="[0-9]*"
  maxLength={6}
  className="tracking-[0.5em] text-center text-2xl"
/>
```

---

## 7. 구현 노트

### 해야 할 것

1. **에러 상태 명시적 처리**
   - SMS 발송 실패, 코드 만료, 이미 투표함
   - 각각 다른 메시지와 복구 경로 제공

2. **로딩 상태**
   - 후보 목록: 스켈레톤 그리드
   - 제출 중: 버튼 비활성화 + 스피너

3. **낙관적 업데이트 금지**
   - 투표 제출은 서버 응답 확인 후에만 완료 처리
   - 이중 제출 방지 (버튼 즉시 비활성화)

4. **세션 만료 처리**
   - 투표 중 세션 만료시 안내 후 인증 페이지로

### 하지 말아야 할 것

1. **전역 상태 남용**
   - 후보 목록을 Zustand에 넣지 말 것 (서버 데이터임)
   - 선택 상태만 Zustand 사용

2. **복잡한 폼 라이브러리**
   - react-hook-form 불필요 (폼이 단순함)
   - 직접 useState로 충분

3. **가상화 라이브러리**
   - 50명은 필요 없음, 오버엔지니어링

---

## 8. 개선 제안

### 폴더 구조

```
/app
  /vote/[electionId]/page.tsx          # SMS 인증
  /vote/[electionId]/ballot/page.tsx   # 투표
  /vote/[electionId]/complete/page.tsx # 완료
  /admin/...

/components
  /vote
    candidate-card.tsx
    candidate-grid.tsx
    selection-footer.tsx
    submit-confirm-modal.tsx
  /auth
    sms-verification.tsx
    token-input.tsx
  /admin
    ...
  /ui  # shadcn 컴포넌트

/stores
  ballot-store.ts

/lib
  api.ts  # fetch 래퍼
```

### 추가 고려사항

| 항목 | 권장 |
|------|------|
| 접근성 | 후보 카드에 role="checkbox", aria-checked 추가 |
| 키보드 | 엔터로 선택, Tab 순회 지원 |
| 오프라인 | 투표 중 네트워크 끊김 감지 및 안내 |
| 진행률 | 상단에 단계 표시 (1. 인증 → 2. 선택 → 3. 완료) |

---

## 9. 결론

| 평가 항목 | 결과 |
|-----------|------|
| 구현 복잡도 | 중간 (1-2주 예상) |
| 실현 가능성 | 높음 |
| 기술 스택 | 적절 |
| Zustand 사용 | 과하지 않게 제한하면 적절 |
| 50명 후보 | 단순 그리드로 충분 |

제안된 설계로 진행해도 됩니다. 위의 구현 노트를 참고하여 에러/로딩 처리에 신경 쓰시기 바랍니다.
