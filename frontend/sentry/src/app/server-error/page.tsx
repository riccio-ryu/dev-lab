// 빌드할 때 이 페이지를 미리 그리지 말고, 요청이 올 때마다 그리라는 설정.
// 없으면 빌드 중에 에러가 나서 빌드가 실패한다.
export const dynamic = "force-dynamic";

export default function ServerErrorPage() {
  throw new Error("Sentry lab: server component error");
}
