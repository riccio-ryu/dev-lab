import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next'

// Sentry 마법사가 이 설정을 withSentryConfig로 감쌌다 (소스맵 업로드)
const nextConfig: NextConfig = {}

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/uploading/bundler-plugin-options/

  org: "riccio-lab",

  project: "dev-lab-sentry",

  // Only print logs for uploading source maps in CI
  // [실험] 로컬 빌드에서도 소스맵 업로드 로그를 보려고 끈다 (원래: !process.env.CI)
  silent: false,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // 광고 차단 우회(tunnel)는 여기 tunnelRoute 대신 Sentry.init에서 켠다.
  // 마법사는 tunnelRoute: "/monitoring" 을 넣었지만 SDK 11.28에서 deprecated:
  //   브라우저 instrumentation-client.ts → tunnel: true
  //   서버 sentry.server.config.ts → integrations: [Sentry.serveTunnelIntegration()]

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  }
});
