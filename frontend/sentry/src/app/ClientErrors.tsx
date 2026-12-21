"use client";

import { useState } from "react";
import * as Sentry from "@sentry/nextjs";

function failCardPayment(orderId: string) {
  // 에러를 throw 하지 않고 직접 보낸다(화면은 멀쩡하게 두고 기록만 남기는 방식)
  Sentry.captureException(new Error(`주문 실패: ${orderId}`), {
    fingerprint: ["order-failed", "card"],
  });
}

function failPointPayment(orderId: string) {
  Sentry.captureException(new Error(`주문 실패: ${orderId}`), {
    fingerprint: ["order-failed", "point"],
  });
}

export default function ClientErrors() {
  const [broken, setBroken] = useState(false);

  if (broken) {
    throw new Error("Sentry lab: render error");
  }

  return (
    <div>
      <button onClick={() => failCardPayment(`card-${Date.now()}`)}>
        카드 결제 실패
      </button>

      <button
        onClick={() => {
          failPointPayment(`point-${Date.now()}`);
        }}
      >
        포인트 결제 실패
      </button>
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
