// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://55a4153307103b5520fae3efbd769a34@o4512616963768320.ingest.us.sentry.io/4512620810600448",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  // [실험] 1 = 요청 100%를 기록한다. 운영(오늘운)에서는 0.1 정도로 낮춘다. 무료 플랜 사용량이 빨리 찬다.
  tracesSampleRate: 1,

  // Issues 화면에서 production / development 로 거를 수 있게 한다.
  // next dev = development, next build + next start = production
  environment: process.env.NODE_ENV,

  // 광고 차단 우회: sentry.io 대신 우리 서버로 보내고, 서버(serveTunnelIntegration)가 Sentry로 넘긴다
  tunnel: true,

  // Turns off collection of data that could identify users. Adjust per category:
  // https://docs.sentry.io/platforms/javascript/configuration/options/#dataCollection
  dataCollection: {
    userInfo: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    httpBodies: [],
    httpHeaders: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    cookies: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
