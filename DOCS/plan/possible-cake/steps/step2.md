# Step 2: client-scaffold-and-landing

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (전체 플로우 1번, "디자인 원칙")
- DOCS/plan/possible-cake/ADR.md (ADR-1: 프론트엔드 프레임워크)
- DOCS/plan/possible-cake/architecture.md ("컴포넌트 개요" client 부분, "파일/모듈 구조")

## 배경
서버(step0, step1)는 이미 준비되어 있다. 이번 step은 프론트엔드 프로젝트를 처음 만들고, 가장 첫 화면인 랜딩 페이지만 완성한다. 이후 step들이 이 뼈대(라우팅) 위에 화면을 하나씩 추가한다.

## 작업

`client/` 디렉터리를 Vite + React (+ TypeScript)로 초기화한다.

라우팅 뼈대를 만든다 (`client/src/App.tsx`). 다음 경로를 준비하되, 이 step에서는 `/`(랜딩)만 실제로 구현하고 나머지는 아직 빈 placeholder 컴포넌트로 둔다:
```
/            → LandingPage
/prep        → PhotoPrepPage (placeholder, step3에서 구현)
/nickname    → NicknamePage (placeholder, step4에서 구현)
/room/:code  → CakeRoomPage (placeholder, step5에서 구현)
```

`client/src/pages/LandingPage.tsx`:
- 흰 배경 전체 화면
- "가능충 케이크" 제목 — 궁서체 계열 폰트(CSS `font-family`에 `Batang, "궁서", serif` 등 시스템 궁서체 폴백 체인 사용, 웹폰트 별도 로드는 하지 않는다), 큰 글자 크기, 검정색 텍스트
- 밑에 `start` 버튼 — 클릭 시 `/prep`으로 이동
- 색상은 PRD "디자인 원칙"에 따라 흑/백/회색조만 사용

전역 스타일(`client/src/index.css` 등)에 흑백 톤 기본값(배경 흰색, 텍스트 검정)을 정의해서 이후 step들이 그대로 상속받게 한다.

## AC
- `cd client && npm run build` 성공 (타입 에러 없이 빌드됨).
- `cd client && npm run dev`로 실행 후 `/`에 접속하면 제목과 start 버튼이 보이고, 버튼 클릭 시 URL이 `/prep`으로 바뀐다 — 이 확인은 자동화된 테스트가 아니어도 되며, 빌드 성공과 라우팅 코드 리뷰로 충분하다.

## 금지
- 사진 업로드나 편집 기능을 이 step에서 만들지 마라. 이유: step3의 범위다. `/prep`은 자리만 잡아두는 placeholder면 충분하다.
- 서버(step0/step1)와의 통신 코드를 아직 추가하지 마라. 이유: 이 step은 정적 화면 하나만 다룬다.
