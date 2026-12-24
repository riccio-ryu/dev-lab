// ✍️ Task 5에서 사용자가 구현한다.
// 승인 요청의 멱등성 키. 성공 페이지를 새로고침해도 같은 값이 나와야 한다.
export function getConfirmKey(params: { orderId: string; paymentKey: string }): string {
  return `confirm_${params.orderId}_${params.paymentKey}`
}
