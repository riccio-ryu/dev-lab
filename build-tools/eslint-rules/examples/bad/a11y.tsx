// 걸려야 하는 룰
// - jsx-a11y/alt-text: alt 없는 이미지 (스크린 리더가 파일 이름을 읽는다)
// - jsx-a11y/click-events-have-key-events: 클릭만 되고 키보드로는 못 누름
// - jsx-a11y/no-static-element-interactions: div에 onClick (button을 써야 함)
export function Banner({ onClose }: { onClose: () => void }) {
  return (
    <section>
      <img src="/banner.png" />
      <div onClick={onClose}>닫기</div>
    </section>
  )
}
