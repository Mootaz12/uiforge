FROM docker.io/library/node:26.14.0-alpine
RUN apk add --no-cache wget
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 8080
CMD ["npx", "tsx", "src/server.ts"]
