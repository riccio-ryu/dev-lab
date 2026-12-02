// 같은 함수를 lodash · lodash-es · es-toolkit에서 가져올 때 번들 크기가 얼마나 다른지 잰다.
// esbuild로 브라우저용 번들을 minify해서 만들고, 바이트 수와 gzip 크기를 표로 찍는다.
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'

const libs = ['lodash', 'lodash-es', 'es-toolkit']
const cases = [['debounce'], ['groupBy'], ['pick'], ['debounce', 'groupBy', 'pick']]

async function bundleSize(lib: string, names: string[]) {
  // lodash는 CommonJS라 이름만 골라 가져와도 전체가 딸려 오는지 보려고 같은 import 문을 쓴다
  const contents = `import { ${names.join(', ')} } from '${lib}'\nconsole.log(${names.join(', ')})`
  const result = await build({
    stdin: { contents, resolveDir: process.cwd() },
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    write: false,
    logLevel: 'silent',
  })
  const code = result.outputFiles[0].contents
  return { raw: code.byteLength, gzip: gzipSync(code).byteLength }
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

console.log(`| 가져온 함수 | ${libs.join(' | ')} |`)
console.log(`|---|${libs.map(() => '---').join('|')}|`)
for (const names of cases) {
  const cells = []
  for (const lib of libs) {
    const { raw, gzip } = await bundleSize(lib, names)
    cells.push(`${kb(raw)} (gzip ${kb(gzip)})`)
  }
  console.log(`| ${names.join(', ')} | ${cells.join(' | ')} |`)
}
