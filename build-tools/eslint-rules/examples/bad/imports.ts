// 걸려야 하는 룰
// - no-restricted-imports: 팀 규칙 "lodash 대신 es-toolkit" (설정만으로 강제)
// - import/no-duplicates: 같은 모듈을 두 줄로 import
// - @typescript-eslint/no-explicit-any: any 사용
// lodash는 설치하지 않았다. 이 파일은 lint 대상일 뿐 실행하지 않는다.
// @ts-expect-error lodash 미설치
import { debounce } from "lodash";
import { useState, useEffect } from "react";

export const onSearch = debounce((query: any) => console.info(query), 300);
export { useState, useEffect };
