# Step 3: client-photo-prep

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (전체 플로우 2번, In-scope 사진 업로드/편집 항목)
- DOCS/plan/possible-cake/ADR.md (ADR-2: 이미지 편집 방식)
- DOCS/plan/possible-cake/architecture.md ("컴포넌트 개요", "데이터 흐름" 1번)
- client/src/App.tsx, client/src/pages/LandingPage.tsx (step2 산출물 — 라우팅과 스타일 기반을 그대로 따른다)

## 배경
step2에서 만든 `/prep` 경로는 아직 placeholder다. 이 step에서 실제 사진 업로드 + 편집 + 목록 화면을 완성한다. 이 단계는 전부 브라우저 로컬에서만 동작한다 — 서버와 통신하지 않는다(PRD: 방 진입 전까지 공유 안 됨).

## 작업

Fabric.js를 client 의존성에 추가한다.

`client/src/pages/PhotoPrepPage.tsx`:
- 업로드 버튼(파일 input, `accept="image/jpeg,image/png,image/heic"`, 다중 선택 가능하되 이미 30장이면 추가 업로드 비활성화 — ADR-6/PRD 업로드 제한: 파일당 10MB, jpg/png/heic)
- 10MB 초과 또는 형식이 다른 파일은 업로드 거부하고 사용자에게 알림 표시
- 업로드된 파일을 선택하면 즉시 `PhotoEditorModal`을 연다
- 편집 완료(저장)된 사진은 페이지 로컬 상태(배열)에 추가되고, 그리드 목록에 썸네일로 표시(가로로 채우고 넘치면 다음 줄 — flexbox/grid wrap으로 구현)
- 사진 30장이 다 채워지지 않아도, 목록 아래(또는 옆)에 다음 단계로 가는 버튼을 둔다. 이 버튼은 `/nickname`으로 이동한다 (버튼 라벨은 "다음" 정도로 충분 — 방 생성/입장 문구는 step4의 NicknamePage에서 다룬다)
- 편집된 사진 목록은 이후 step(step4, step5)에서도 써야 하므로, React Context나 상위 상태 관리(App.tsx 레벨의 state, 혹은 간단한 전역 store)로 들고 있어 라우팅 이동 후에도 유지되게 한다. 새 라이브러리(Redux 등) 도입 없이 React Context로 충분하다.

`client/src/components/PhotoEditorModal.tsx` — Fabric.js 캔버스 기반 팝업. 다음 기능을 모두 지원해야 한다:
- **회전**: 이미지를 90도 단위 또는 자유 각도로 회전(재량, 버튼 하나로 충분히 동작하면 됨)
- **자르기(crop)**: 사용자가 사각형 영역을 지정해 자르기
- **마스킹(가리기)**: 사용자가 지정한 영역을 검게(또는 불투명하게) 덮어 가림
- **누끼따기**: 지우개 브러시로 문지른 영역이 투명해짐(`globalCompositeOperation = 'destination-out'` 방식). 지우개 크기를 슬라이더 등으로 조절 가능해야 함
- **되돌리기/앞으로 가기(undo/redo)**: 각 편집 동작마다 캔버스 상태 스냅샷을 스택에 쌓고 undo/redo로 이동
- **저장 버튼**: 최종 캔버스를 base64 PNG(투명 배경 유지)로 직렬화해 `PhotoPrepPage`에 전달하고 모달을 닫음

`client/src/lib/imageEditor.ts` — Fabric.js 관련 헬퍼(캔버스 초기화, 회전/자르기/지우개 로직)를 이 파일에 모아 `PhotoEditorModal.tsx`가 이를 사용하는 구조로 분리한다.

## AC
- `cd client && npm run build` 성공.
- 수동 확인(자동 테스트로 대체하기 어려운 캔버스 상호작용이므로): `npm run dev`로 실행해 이미지 업로드 → 편집 팝업에서 회전/자르기/마스킹/지우개(누끼) 각각 최소 1회 동작 확인 → undo/redo로 되돌아가지는지 확인 → 저장 시 목록에 썸네일이 추가되는지 확인. 이 수동 확인 결과를 report에 기록한다.
- 31번째 파일 업로드 시도 시 거부되는지, 11MB 파일 업로드 시 거부되는지 확인.

## 금지
- 서버 API를 호출하지 마라. 이유: PRD상 이 단계는 로컬 전용이다.
- Redux 등 무거운 상태관리 라이브러리를 도입하지 마라. 이유: React Context로 충분한 규모다.
