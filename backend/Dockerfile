FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY public ./public
COPY *.cjs ./
RUN mkdir -p /data && chown node:node /data
USER node
ENV PORT=8080 BB_DB=/data/brainybitz.sqlite
EXPOSE 8080
CMD ["node","server.cjs"]
