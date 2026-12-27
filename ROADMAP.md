# 🗺️ 로드맵

앞으로 공부할 주제와 진행 상태입니다. 끝난 실험의 결과는 각 폴더의 README와 [실험 목록](./README.md#-실험-목록)에 있습니다.

## 🧭 고르는 기준

무엇을 먼저 할지는 위에서부터 봅니다.

1. **날짜가 정해져 있나?** 날짜가 가까운 주제를 먼저 한다.
2. **자주 요구되는데 아직 해 본 적이 없나?** 한 번 해 두면 여러 곳에 쓰인다.
3. **설명하다 막힌 적이 있나?** 다시 물어볼 가능성이 높다.
4. **이미 만든 것 위에 쌓을 수 있나?** 비슷하면 빨리 끝나는 쪽을 먼저 한다.

새 폴더를 만들지, 기존 실험을 넓힐지

- 기존 코드가 없으면 못 하는 질문이면 기존 실험을 넓힌다. (예: 여러 상품 카드는 `QuantitySelector`가 있어야 했다)
- 기존 코드와 상관없이 할 수 있으면 새 폴더를 만든다.

실험까지 할지, 공부만 할지

- 직접 해 봤다고 말할 수 있어야 하면 실험까지 한다. 숫자를 재거나, 일부러 버그를 넣어 확인한다.
- 개념만 설명할 수 있으면 되는 주제는 작은 예제와 README 정리로 끝낸다.

## 🚧 진행 중

없음

## ⬜ 다음

순서대로 진행합니다.

| # | 주제 | 핵심 질문 | 폴더 | 방식 | 예정 |
| --- | --- | --- | --- | --- | --- |
| 1 | 웹 접근성 (KWCAG) | 레이블·포커스·대체 텍스트·명도 대비를 axe와 Lighthouse로 검사하고 고치면? 스크린 리더로는 어떻게 들리나? | `frontend/a11y-kwcag` | 실험 | |
| 2 | Lighthouse 성능 | LCP·CLS·INP는 무엇이고, 측정할 때마다 점수가 흔들리는 이유는? LCP 요소는 어떻게 줄이나? | `frontend/a11y-kwcag` 안에 정리 | 공부 + 실험 | |
| 3 | E2E 테스트 (Playwright) | 실제 브라우저에서 사용자 흐름을 확인하려면? 접근성 검사(axe)도 CI에 넣을 수 있나? | 미정 | 실험 | |
| 4 | 전역 상태 (Zustand · Jotai) | 여러 컴포넌트가 같이 쓰는 상태는 어디에 두나? 두 라이브러리는 무엇이 다른가? | 미정 | 실험 | |

끝난 [커머스 주문서](./frontend/commerce-checkout)의 가짜 결제창을 [결제 API 서버](./backend/payment-api)로 바꿔 쇼핑몰 ↔ PG사를 실제로 잇는 것은 선택 단계로 남겨 두었다.

## 💤 나중에

순서는 아직 정하지 않았습니다.

| 주제 | 핵심 질문 |
| --- | --- |
| 렌더링 전략 | 같은 페이지를 SSG·ISR·SSR·CSR로 만들면 빌드 결과와 응답 시점이 어떻게 다른가? |
| 이벤트 루프 | 마이크로태스크와 매크로태스크는 어떤 순서로 실행되나? |
| 배포 후 청크 로드 에러 · 캐시 버스팅 | 옛 HTML이 지워진 청크를 요청하면 무슨 일이 생기고, 어떻게 복구하나? 해시 파일명은 언제 바뀌나? |
| 제어 vs 비제어 컴포넌트 | 같은 폼을 두 방식으로 만들면 렌더 횟수가 어떻게 다른가? |
| Next.js 보안 | middleware 인증 우회(CVE-2025-29927), 서버 환경 변수가 번들로 새는 경우, SSRF |
| Babel | 최소 설정으로 무엇이 바뀌나? 플러그인을 직접 만들면? |
| Vite | 개발 서버는 왜 빠른가? SSR 미들웨어 모드는? |
| React Streaming SSR (fastify) | `renderToPipeableStream`, Suspense 경계, selective hydration |
| vanilla-extract | zero-runtime CSS는 styled-components와 무엇이 다른가? |
| 차트 라이브러리 어댑터 | 라이브러리를 바꿔도 화면 코드는 그대로 두려면? |
| 웹뷰 ↔ 네이티브 브릿지 | `postMessage`로 메시지 규약을 어떻게 설계하나? |
| BFF (Node.js) | 여러 API 응답을 화면에 맞게 묶는 얇은 서버를 만들면? |
| ESLint 룰을 모노레포에 적용 | `no-raw-price-format`을 `pnpm-turborepo-vitest`의 web에 붙이면 실제 코드에서 무엇이 걸리나? 공유 설정 패키지(`packages/eslint-config`)로 나누면? (`eslint-rules` 확장) |
| 컨테이너 배포 (Docker · kind · ArgoCD) | 컨테이너는 무엇을 해결하나? Deployment·Service·Ingress의 역할, push 배포(GitHub Actions)와 GitOps(ArgoCD)의 차이 |
| Vue + React 한 모노레포 | `apps/vue-shop`을 붙여 `@lab/utils`만 같이 쓰면? (`pnpm-turborepo-vitest` 확장) |

## ✅ 끝남

| 끝난 날 | 주제 | 폴더 |
| --- | --- | --- |
| 2026-12-27 | Grafana + Loki (pino JSON 로그 → Alloy → Loki, 레이블 vs 본문, LogQL 지표 쿼리, 대시보드·알림 provisioning, 장애 재현으로 알림 확인) | [build-tools/grafana-loki](./build-tools/grafana-loki) |
| 2026-12-26 | 결제 API 서버 (Express + PostgreSQL, 멱등성 키 ON CONFLICT, FOR UPDATE로 동시 부분 취소, 카드사 호출은 트랜잭션 밖, 100만 건 인덱스·cursor, CI Postgres 서비스 컨테이너) | [backend/payment-api](./backend/payment-api) |
| 2026-12-25 | 커머스 주문서 (금액 계산 순수 함수, 2단계 PG 흐름, 멱등성 키로 중복 주문·승인 막기, 낙관적 업데이트) | [frontend/commerce-checkout](./frontend/commerce-checkout) |
| 2026-12-21 | Sentry (에러 수집 경로, 소스맵, fingerprint, tunnel, 알림) | [frontend/sentry](./frontend/sentry) |
| 2026-12-12 | ESLint 룰 (플러그인·`no-restricted-imports`·AST 커스텀 룰 + RuleTester, Oxlint·Biome·Prettier 비교, 폴더 전용 CI) | [build-tools/eslint-rules](./build-tools/eslint-rules) |
| 2026-12-07 | A/B 테스트 (쿠키·해시 그룹 나누기, 서버·클라이언트 분기, z-검정, 표본 크기 시뮬레이션) | [frontend/ab-test](./frontend/ab-test) |
| 2026-12-06 | ts-pattern · es-toolkit (exhaustive 검사, lodash와 쓰는 법·타입·번들 크기 비교) | [frontend/ts-pattern-es-toolkit](./frontend/ts-pattern-es-toolkit) |
| 2026-11-29 | Storybook (ui 패키지 stories, play 함수) | [build-tools/pnpm-turborepo-vitest](./build-tools/pnpm-turborepo-vitest) |
| 2026-11-28 | Jest (Vitest 테스트 옮기기, mock) | [frontend/jest](./frontend/jest) |
| 2026-11-23 | 모노레포 + 단위·컴포넌트 테스트 + CI 품질 게이트 | [build-tools/pnpm-turborepo-vitest](./build-tools/pnpm-turborepo-vitest) |
| 2026-11-19 | Next 10 → 14 버전업 | [frontend/next-10-to-14](./frontend/next-10-to-14) |
