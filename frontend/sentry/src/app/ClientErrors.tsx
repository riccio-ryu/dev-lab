"use client";

import { useState } from "react";

export default function ClientErrors() {
  const [broken, setBroken] = useState(false);

  if (broken) {
    throw new Error("Sentry lab: render error");
  }

  return (
    <div>
      <button onClick={() => setBroken(true)}>렌더링 에러</button>

      <button
        onClick={() => {
          throw new Error("Sentry lab: event handler error");
        }}
      >
        이벤트 핸들러 에러
      </button>
    </div>
  );
}
