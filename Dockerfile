FROM node:24-alpine

RUN apk add --no-cache ffmpeg

WORKDIR /app
COPY package.json ./
COPY server.mjs ./
COPY benchmark.mjs ./
COPY target-size-benchmark.mjs ./
COPY src ./src
COPY scripts ./scripts
COPY public ./public
COPY data/benchmark ./data/benchmark

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.mjs"]
