import { pino } from 'pino'

// JSON 로그 한 줄씩. level은 숫자(30) 대신 문자열(info)로 찍는다 → Loki에서 레이블로 쓰기 쉽다
export function createLogger(level = process.env.LOG_LEVEL ?? 'info', destination?: NodeJS.WritableStream): pino.Logger {
  const options: pino.LoggerOptions = {
    level,
    base: undefined, // pid·hostname은 빼고
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
  }
  return destination ? pino(options, destination as pino.DestinationStream) : pino(options)
}
