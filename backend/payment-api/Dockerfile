# payment-api 컨테이너 (build-tools/grafana-loki의 compose가 이걸로 띄운다)
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
# tsx(devDependency)로 TypeScript를 바로 실행하므로 개발 의존성까지 설치한다
RUN npm ci --no-audit --no-fund
COPY . .
ENV PORT=3000
EXPOSE 3000
# npm을 거치지 않고 node로 직접 실행한다: npm이 찍는 「> payment-api-lab@0.0.0 start」 같은 줄이 로그에 섞이지 않게.
# 마이그레이션의 성공 메시지(일반 텍스트)는 버리고, 서버 로그만 JSON으로 남긴다.
CMD ["sh", "-c", "node --import tsx scripts/migrate.ts > /dev/null && exec node --import tsx src/server.ts"]
