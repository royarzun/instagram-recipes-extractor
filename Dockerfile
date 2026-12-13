FROM node:26-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.ts ./
COPY src ./src
RUN npm run build

FROM node:26-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY scripts ./scripts
COPY --from=web /app/dist ./dist
# yt-dlp y Whisper se bajan la primera vez y quedan junto a los datos.
ENV RECETAS_DATOS=/datos RECETAS_HOST=0.0.0.0 RECETAS_PUERTO=3210 UV_CACHE_DIR=/datos/cache/uv UV_PYTHON_INSTALL_DIR=/datos/cache/python HF_HOME=/datos/cache/whisper
RUN mkdir /datos && chown node /datos
USER node
VOLUME /datos
EXPOSE 3210
CMD ["node", "src/servidor/index.ts"]
