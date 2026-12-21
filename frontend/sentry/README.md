# Sentry

> 📅 2026-12-17 ~ 12-21 · 🏷️ Sentry, 에러 모니터링, 소스맵, fingerprint, tunnel, Next.js App Router

## 🎯 목적 / 질문

- 에러 수집(Sentry)은 로그와 무엇이 다른가?
- 브라우저·서버에서 난 에러가 각각 어떤 경로로 Sentry에 들어가나?
- 소스맵은 왜 필요하고, 왜 공개하면 안 되나?
- 같은 에러는 어떤 기준으로 하나의 이슈로 묶이나? 그 기준을 바꾸려면?
- 광고 차단기 때문에 에러가 안 들어오는 문제는 어떻게 푸나?

여기서 연습한 설정을 운영 중인 개인 서비스(Next 16 App Router, Vercel)에 그대로 옮기는 것이 목표라 같은 구성으로 만들었다.

## 🛠️ 환경

| | 버전 |
| --- | --- |
| Node | 24.15.0 (`.nvmrc`) |
| Next.js | 16.5 (App Router) |
| React | 19.3 |
| @sentry/nextjs | 11.28 (`npx @sentry/wizard@latest -i nextjs`로 설치) |
| TypeScript | 5.9 |

Sentry는 무료 Developer 플랜(US 리전)을 썼다.

## ▶️ 실행 방법

```bash
nvm use
npm install
npm run typecheck
npm run build    # 빌드 끝에 소스맵을 Sentry로 올린다 (토큰 필요)
npm start        # http://localhost:3000
```

- 소스맵 업로드 토큰은 `.env.sentry-build-plugin`의 `SENTRY_AUTH_TOKEN`에 있다. 마법사가 만들고, `.gitignore`에 들어 있어 커밋되지 않는다. 토큰이 없으면 빌드는 되고 업로드만 빠진다.
- 소스맵 비교는 꼭 `build` + `start`로 한다. `next dev`는 코드를 압축하지 않아서 소스맵 없이도 원래 코드가 보인다.

## 📁 구성

```
sentry/
├── next.config.ts                # withSentryConfig: 빌드 뒤 소스맵 업로드
├── sentry.server.config.ts       # Node 서버용 Sentry.init (+ serveTunnelIntegration)
├── sentry.edge.config.ts         # Edge 런타임용 Sentry.init
├── src/
│   ├── instrumentation.ts        # 서버 시작 시 런타임에 맞는 config를 불러옴, onRequestError
│   ├── instrumentation-client.ts # 브라우저용 Sentry.init (tunnel: true)
│   └── app/
│       ├── global-error.tsx      # 렌더링 에러를 captureException으로 직접 보냄
│       ├── ClientErrors.tsx      # 버튼: 렌더링 에러, 이벤트 핸들러 에러, 주문 실패(카드·포인트)
│       ├── server-error/page.tsx # 서버 컴포넌트 에러
│       └── api/error/route.ts    # Route Handler 에러
└── images/                       # Sentry 화면 스크린샷
```

## 📚 개념 정리

### 에러 수집 vs 로그

| | 로그 (Loki, CloudWatch 등) | 에러 수집 (Sentry) |
| --- | --- | --- |
| 무엇을 남기나 | 서버가 출력한 모든 줄 | 에러 하나마다 스택 트레이스, 브라우저·OS, 직전 행동(breadcrumbs), release |
| 어디서 | 주로 서버 | 브라우저와 서버 모두 |
| 묶기 | 직접 검색해서 찾는다 | 같은 에러를 **이슈 하나**로 묶고 횟수를 센다 |
| 알림 | 쿼리 조건으로 직접 만든다 | 「새 이슈가 생기면」처럼 이슈 단위로 건다 |

브라우저에서 난 에러는 서버 로그에 아예 남지 않는다. 사용자 화면에서 무슨 일이 났는지는 에러 수집 도구로만 알 수 있다.

### 에러가 Sentry로 들어가는 경로

| 에러가 난 곳 | 누가 잡나 | Sentry 표시 |
| --- | --- | --- |
| 브라우저: 이벤트 핸들러 | `window.onerror`에 Sentry가 붙인 핸들러 (자동) | `mechanism: auto.browser.global_handlers.onerror`, Unhandled |
| 브라우저: 렌더링 | React가 에러를 받아 화면을 바꾸므로 `window.onerror`까지 안 온다 → `global-error.tsx`가 `captureException`으로 직접 보낸다 | handled |
| 서버: 서버 컴포넌트 · Route Handler | Next가 `instrumentation.ts`의 `onRequestError`를 부른다 | Unhandled, `GET /server-error` 같은 요청 정보 |
| 코드에서 직접 | `Sentry.captureException(error)` (화면은 그대로 두고 기록만) | `mechanism: generic`, handled |

라우트에 `error.tsx`를 두면 렌더링 에러를 그 파일이 먼저 받는다. 그때는 `error.tsx`에서도 `captureException`을 불러야 Sentry에 들어간다.

### 마법사가 만든 파일

| 파일 | 언제 실행되나 | 하는 일 |
| --- | --- | --- |
| `instrumentation-client.ts` | 브라우저에서 페이지를 열 때 | 브라우저용 `Sentry.init` |
| `instrumentation.ts` | 서버가 켜질 때 한 번 | `NEXT_RUNTIME`에 따라 server/edge config를 불러온다. `onRequestError` 연결 |
| `sentry.server.config.ts` | Node 서버 | 서버용 `Sentry.init` |
| `sentry.edge.config.ts` | Edge 런타임 (proxy, edge route) | Edge용 `Sentry.init`. 이 앱은 Edge를 안 쓰지만 마법사가 항상 만든다 |
| `global-error.tsx` | 렌더링 에러를 아무도 받지 않았을 때 | 에러 화면 + `captureException` |
| `next.config.ts` (`withSentryConfig`) | `next build` | 소스맵 업로드, 업로드 뒤 브라우저용 `.map` 삭제 |

### 소스맵

- 운영 빌드는 코드를 압축해서 한 줄짜리 파일(`chunks/2dbrtf3fnpp6b.js:1:398`)로 만든다. 소스맵은 압축된 위치를 원래 파일·줄로 되돌리는 지도다.
- **공개하면 안 되는 이유**: 소스맵이 있으면 누구나 원래 코드(주석, 변수 이름, 내부 API 경로)를 그대로 볼 수 있다. 그래서 Sentry에만 올리고, 브라우저가 받는 `.next/static`에서는 지운다.
- **debug ID**: 빌드할 때 JS 파일과 소스맵에 같은 ID를 넣는다. Sentry는 이 ID로 둘을 짝짓는다.

### DSN과 토큰

| | DSN | 인증 토큰 (`SENTRY_AUTH_TOKEN`) |
| --- | --- | --- |
| 하는 일 | 「이 프로젝트로 이벤트를 보내라」는 주소 | 소스맵 업로드, release 만들기 |
| 공개돼도 되나 | ✅ 어차피 브라우저 JS에 실린다. 할 수 있는 일은 이벤트 보내기뿐 | ❌ 커밋하면 안 된다 (`.env.sentry-build-plugin`, CI·Vercel 환경 변수) |

### fingerprint (이슈 묶는 기준)

- 기본은 **스택 트레이스**다. 프레임마다 「파일 + 함수 이름 + 그 줄의 코드 내용」을 본다. **줄 번호는 보지 않는다.** 위에 코드 한 줄을 추가해도 모든 에러가 새 이슈가 되지 않게 하려는 것이다.
- 에러 메시지는 스택이 없을 때만 쓴다. 그래서 `주문 실패: card-1`과 `주문 실패: point-2`처럼 메시지가 달라도 같은 이슈가 될 수 있다.
- `captureException(error, { fingerprint: [...] })`로 기준을 직접 정할 수 있다. 같은 배열이면 같은 이슈다.

### tunnel (광고 차단 우회)

광고 차단기는 `*.sentry.io`로 가는 요청을 막는다. tunnel을 켜면 브라우저가 우리 서버(같은 도메인)로 보내고, 서버가 Sentry로 넘긴다. 대신 그만큼 서버가 일을 더 한다(호스팅 비용).

### environment

SDK는 `Sentry.init`의 `environment` → `SENTRY_ENVIRONMENT` → (`NEXT_PUBLIC_`)`VERCEL_TARGET_ENV`·`VERCEL_ENV` → `NODE_ENV` 순서로 정한다. 처음엔 `environment: process.env.NODE_ENV`를 직접 넣었는데, 이러면 Vercel preview 배포도 `production`으로 찍힌다(preview도 `NODE_ENV`는 production). 최종 리뷰에서 지적받고 SDK 코드(`@sentry/nextjs/build/cjs/server/index.js`)로 확인한 뒤 뺐다. 브라우저 코드에서는 `NEXT_PUBLIC_`이 붙은 변수만 번들에 들어가서 `process.env.VERCEL_ENV`를 써도 비어 있다.

### 여기서 안 쓴 기능

- **Session Replay**: 에러 직전의 화면을 영상처럼 다시 본다. 번들이 커지고, 입력값 가리기(마스킹) 같은 개인정보 설정을 따로 따져야 해서 뺐다.
- **Logs**: 앱 로그를 Sentry로 보낸다. 서버 로그는 Loki 같은 로그 도구로 따로 볼 생각이라 뺐다.
- **Profiling**: 함수별 CPU 시간을 잰다.

## 🔬 해본 것

1. `npx @sentry/wizard@latest -i nextjs`로 연결했다. 개인정보 줄이기 Yes, tunnel Yes, Tracing Yes, Replay·Logs·예제 페이지·CI는 No.
2. 마법사가 넣은 설정 두 개가 SDK 11.28에서 **deprecated**였다. 빌드 경고를 보고 SDK 타입 정의(`.d.ts`)의 안내대로 바꿨다.
   - `tunnelRoute: "/monitoring"` → 브라우저 `tunnel: true` + 서버 `integrations: [Sentry.serveTunnelIntegration()]`
   - (소스맵 비교용) `sourcemaps.disable` → `sourcemaps.injectDebugIds: false`
3. 에러 네 종류를 만들어 운영 빌드에서 한 번씩 냈다. 렌더링, 이벤트 핸들러, 서버 컴포넌트, Route Handler.
4. 소스맵을 끈 빌드와 켠 빌드에서 같은 「이벤트 핸들러 에러」를 내고 스택 트레이스를 비교했다.
5. 브라우저 Network 탭에서 에러 전송 주소를 확인했다.
6. 「주문 실패」를 서로 다른 두 함수(카드·포인트)에서 `captureException`으로 보냈다. fingerprint 없이 한 번, 결제 수단별 fingerprint를 붙여 한 번.
7. Sentry 화면에서 알림 규칙(「새 이슈가 생기면 메일」)을 만들었다.

## ✅ 결과 & 배운 점

### 에러 네 종류가 모두 들어왔다

![Issues 목록](./images/issues-feed.png)

- 렌더링 에러만 `Unhandled` 표시가 없다. `global-error.tsx`가 `captureException`으로 **직접** 보냈기 때문이다. 나머지는 아무도 잡지 않은 에러를 Sentry가 자동으로 잡았다.
- 서버 쪽 두 이슈에는 `GET /api/error`, `GET /server-error`처럼 요청 정보가 붙는다.

### 소스맵이 있을 때와 없을 때

| | 소스맵 있음 | 소스맵 없음 |
| --- | --- | --- |
| 위치 | `src/app/ClientErrors.tsx:22:21` | `_next/static/chunks/2dbrtf3fnpp6b.js:1:398` |
| 코드 | 원래 코드가 그대로 보인다 | 「Unminify Code」 버튼만 있다 |
| 프레임 | 우리 코드 1개 | React 내부 프레임 7개(`j8`, `bO`, `ke`…)가 더 나온다 |

- 압축 파일은 줄 번호가 1, 31인데 열 번호가 16만이 넘는다(`:31:164586`). 코드 전체가 몇 줄로 합쳐졌기 때문이다.
- 업로드 뒤 `.next/static`(브라우저에 공개되는 폴더)에는 `.map`이 **0개**였다. `.next/server` 쪽에는 57개가 남았는데, 서버 파일은 브라우저로 나가지 않는다.
- **소스맵이 빠지면 이슈가 쪼개진다.** 위 스크린샷에서 「event handler error」가 이슈 두 개(SENTRY-3, SENTRY-5)로 나뉘었다. 소스맵이 없으니 스택이 압축 파일 이름으로 바뀌어 다른 에러로 판단했다. 운영에서 업로드가 한 번 빠지면 기존 에러가 전부 「새 이슈」로 다시 생기고 알림도 다시 온다.

### tunnel

에러 전송이 `sentry.io`가 아니라 `http://localhost:3000/1s03uz1`(같은 도메인)으로 갔다. 새 방식은 `/monitoring` 같은 고정 경로 대신 DSN에서 만든 경로를 쓴다.

### fingerprint: 예상과 반대로 나왔다

**처음 예상**: 카드·포인트를 다른 함수에서 보내면 이슈 2개, fingerprint로 1개로 합친다.

**실제(fingerprint 없음)**: 카드 2번 + 포인트 2번이 **이슈 하나**(SENTRY-6, 이벤트 4개)로 묶였다.

![fingerprint 전](./images/issues-feed-before-fingerprint.png)

![SENTRY-6 상세](./images/issue-detail-order-failed.png)

스택 트레이스를 보니 함수 이름이 `failPointPayment`가 아니라 `<object>.children.onClick`이었다.
1. 운영 빌드에서 짧은 함수 `failCardPayment` · `failPointPayment`가 버튼의 onClick 안으로 **인라인**됐다.
2. 두 함수의 `captureException(...)` 줄은 **코드 내용이 똑같다.** Sentry는 줄 번호(8번 vs 13번)를 보지 않는다.

→ 「파일·함수·코드 내용」이 같아서 같은 에러가 됐다.

그래서 실험을 반대로 바꿨다. **결제 수단별로 나누기**:

```ts
Sentry.captureException(new Error(`주문 실패: ${orderId}`), {
  fingerprint: ['order-failed', 'card'], // 포인트는 'point'
})
```

![fingerprint 후](./images/issues-feed-after-fingerprint.png)

- 카드 → SENTRY-8(이벤트 2), 포인트 → SENTRY-9(이벤트 2)로 나뉘었다.
- **기존 SENTRY-6은 그대로 남았다.** fingerprint를 바꾸면 예전 이벤트는 옮겨지지 않고, 그 뒤로 들어오는 것부터 새 기준으로 묶인다. 운영에서 규칙을 바꾸면 같은 에러가 새 이슈로 다시 생기고 알림도 다시 온다.

### 이벤트 하나에 담기는 것

위 상세 스크린샷 한 장에 이만큼 들어 있다.
- **release** `32ee6b89a0e4`: 빌드할 때 git 커밋 SHA가 자동으로 붙는다. 「어느 배포부터 났나」를 알 수 있다.
- **environment** `production`: 따로 넣지 않아도 SDK가 정한다(아래 「environment」).
- **Breadcrumbs**: 에러 직전의 클릭과 앞선 이벤트가 시간순으로 남는다.
- **Web Vitals**: Tracing을 켜서 LCP 256ms, INP 48ms, CLS 0이 같이 들어왔다.

### 개인정보

- 마법사에서 「개인정보 줄이기」를 골라 `dataCollection: { userInfo: false, ... }`가 들어갔다(SDK 11에는 예전의 `sendDefaultPii`가 없다).
- 그런데도 이벤트의 Contexts에 **IP로 추정한 위치(구 단위)**가 저장됐다. 운영 서비스라면 Sentry 프로젝트 설정에서 「Prevent Storing of IP Addresses」도 켜야 한다. (그래서 상세 스크린샷은 Contexts 위까지만 잘라서 올렸다.)

### 마법사를 그대로 믿으면 안 된다

최신 마법사(10.0)가 넣은 `tunnelRoute`가 이미 deprecated였다. 빌드 경고를 읽고, `node_modules/@sentry/*/build/types`의 `@deprecated` 주석을 따라가서 새 방식을 찾았다.

## 🚚 운영 서비스에 옮길 때 체크리스트

- [ ] 마법사로 연결하되 `tunnelRoute`가 들어오면 `tunnel: true` + `serveTunnelIntegration()`으로 바꾼다
- [ ] `tracesSampleRate`를 1 → 0.1 정도로 낮춘다 (무료 플랜 사용량)
- [ ] `environment`는 직접 넣지 않는다. SDK가 Vercel의 `VERCEL_ENV`(브라우저는 `NEXT_PUBLIC_VERCEL_ENV`)를 읽어 production / preview를 나눈다
- [ ] Vercel 환경 변수에 `SENTRY_AUTH_TOKEN`을 등록한다 (없으면 소스맵이 안 올라가고 이슈가 쪼개진다)
- [ ] 프로젝트 설정에서 「Prevent Storing of IP Addresses」를 켠다
- [ ] `error.tsx`가 있는 라우트는 그 안에서도 `captureException`을 부른다
- [ ] 알림은 「새 이슈」 하나로 시작하고, 너무 많이 오면 environment · 횟수 조건을 붙인다

## 🔗 참고 링크

- [Sentry: Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/)
- [Sentry: Source Maps (Next.js)](https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/)
- [Sentry: Grouping & Fingerprints](https://docs.sentry.io/concepts/data-management/event-grouping/)
- [Sentry: Data Collection 옵션](https://docs.sentry.io/platforms/javascript/configuration/options/#dataCollection)
- [Next.js: instrumentation (onRequestError)](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation)
