import ClientErrors from "./ClientErrors";
// 에러를 일부러 내는 버튼·링크는 Task 3에서 여기에 붙인다
export default function Home() {
  return (
    <main>
      <h1>Sentry 실험</h1>
      <ClientErrors />
      <ul>
        <li>
          <a href="/server-error">서버 컴포넌트 에러</a>
        </li>
        <li>
          <a href="/api/error">Route Handler 에러</a>
        </li>
      </ul>
    </main>
  );
}
