// 걸려야 하는 룰
// - no-restricted-imports: 팀 규칙 "lodash 대신 es-toolkit" (설정만으로 강제)
// - import/no-duplicates: 같은 모듈을 두 줄로 import
// - @typescript-eslint/no-explicit-any: any 사용
// lodash는 설치하지 않았다. 이 파일은 lint 대상일 뿐 실행하지 않는다.
// ⚠️ 에디터의 "저장 시 ESLint 자동 수정"이 켜져 있으면 아래 react import 두 줄이 한 줄로 합쳐진다(no-duplicates는 fix 가능).
// @ts-expect-error lodash 미설치
import { debounce } from 'lodash'
import { useState } from 'react'
import { useEffect } from 'react'

export const onSearch = debounce((query: any) => console.info(query), 300)
export { useState, useEffect }
