# Sentry 실험 설계 (12-1)

> 2026-12-17 · 폴더 `frontend/sentry/` · 인계 문서 12-1

## 왜 하나

「모니터링과 알림으로 장애를 빠르게 감지하고 재발을 막는다」를 설명할 수 있어야 한다. Sentry를 써 본 적이 없다. 여기서 연습한 뒤 **오늘운(Next 16 App Router, Vercel)에 그대로 옮겨 붙인다.** 그래서 실험 앱도 오늘운과 같은 구성으로 만든다.

## 목표 / 하지 않을 것

**목표**
- Next 16 App Router 앱에 `@sentry/nextjs`를 연결하고, 마법사가 만든 파일이 각각 무슨 일을 하는지 README에 정리한다.
- 에러 네 종류를 일부러 내서 Sentry에 들어오는지 본다: 클라이언트 렌더링 에러, 이벤트 핸들러 에러, 서버 컴포넌트 에러, API Route(Route Handler) 에러.
- 운영 빌드(`next build && next start`)에서 소스맵 업로드 전후로 스택 트레이스가 어떻게 달라지는지 본다.
- 같은 에러가 하나의 이슈로 묶이는 기준(fingerprint)을 확인하고, 직접 fingerprint를 지정해 묶음을 바꿔 본다.
- release·environment 태그를 붙이고, 알림 규칙 1개를 만든다.
- `tunnelRoute`로 광고 차단기를 우회하는 것을 확인한다.

**하지 않을 것**
- 실험 앱 배포(Vercel). 배포 환경 설정은 오늘운 적용 때 한다.
- Session Replay, Logs, Profiling. 에러 수집에 집중한다(README에 개념만).
- 오늘운 적용. 오늘운 저장소에서 따로 한다.
- CI(GitHub Actions) 추가. 실행에 Sentry 토큰이 필요하고, 검사할 로직이 거의 없다.

## 방식

| 안 | 내용 | 결과 |
| --- | --- | --- |
| **1. dev-lab에 새 앱, 로컬 실행** | `frontend/sentry`에 Next 16 앱, 운영 빌드를 로컬에서 띄워 확인 | ✅ 선택 |
| 2. 오늘운에 바로 붙이기 | 연습 없이 실서비스에 설정 | 운영 중인 서비스에서 실험하게 됨, 합의한 순서와 다름 |
| 3. 1 + 실험 앱 Vercel 배포 | 배포 환경까지 확인 | 오늘운 적용 때 어차피 하므로 중복 |

## 정한 것 (Claude)

- **npm + 독립 폴더**, `type: module`, Node 24(`.nvmrc` 24.15.0), Next 16, React 19, TypeScript 5.9. `frontend/ab-test`와 같은 구성.
- **`@sentry/nextjs` 11.x**를 마법사(`npx @sentry/wizard@latest -i nextjs`)로 설치한다. 마법사는 브라우저 로그인과 선택지가 있는 대화형이라 **사용자가 터미널에서 직접 실행**한다. 고를 것:
  - 조직: 가입 때 만든 것, 프로젝트: 새로 만들기(`dev-lab-sentry`)
  - tunnelRoute: 예 / Tracing: 예 / Session Replay·Logs: 아니요 / 예제 페이지: 아니요(직접 만든다) / CI 사용: 아니요
- **비밀 값**: 소스맵 업로드 토큰은 마법사가 만드는 `.env.sentry-build-plugin`에 들어간다. `.gitignore`에 있는지 확인하고 커밋하지 않는다. DSN은 공개돼도 되는 값이지만(브라우저에 실리므로) README에 그 이유를 적는다.
- **Tracing 샘플링**은 실험이라 `1.0`으로 두되, 운영(오늘운)에서는 낮춰야 한다는 점을 README에 남긴다.
- **에러 화면**: 페이지 하나(`/`)에 버튼과 링크 네 개. 서버 컴포넌트 에러는 `/server-error` 페이지, API 에러는 `/api/error` Route Handler. `global-error.tsx`가 클라이언트 렌더링 에러를 Sentry로 보내는지도 본다.

## 누가 무엇을

| 항목 | 담당 |
| --- | --- |
| Next 앱 뼈대(package.json, tsconfig, layout, 빈 페이지), 마법사 실행 안내, 마법사가 만든 파일 설명, README 구성 | Claude |
| 마법사 실행(대화형), Sentry 화면에서 알림 규칙 만들기 | ✍️ 사용자 |
| 에러를 내는 코드 네 가지, fingerprint 지정 코드(`beforeSend` 또는 `Sentry.withScope`), README 「해본 것」「결과 & 배운 점」 | ✍️ 사용자 |

에러 코드와 fingerprint는 "이것들을 쓰세요" 목록으로 한 단계씩 안내한다.

## 확인 방법

- `npm run typecheck`, `npm run build`가 통과한다.
- Sentry Issues 화면에 에러 네 종류가 각각 이슈로 들어온다(스크린샷은 README에 넣지 않고 글로 기록).
- 소스맵 업로드 후 스택 트레이스에 원래 파일 이름·줄 번호가 보인다.
