FROM node:22-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
ENV VITE_STATIC_MATCH_PREVIEWS=true
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    SERVE_FRONTEND=true \
    DEMO_MATCH_ONLY=true \
    DEFAULT_MATCH_ID=1529297 \
    HIGHLIGHTS_VIDEO_PATH=/app/backend/data/media/rcb-mi.mp4 \
    CHECKPOINT_DB_PATH=/tmp/matchlens/checkpoints.sqlite
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/app ./backend/app
COPY backend/data/ipl.duckdb ./backend/data/ipl.duckdb
COPY backend/data/sample_matches/1529297.json ./backend/data/sample_matches/1529297.json
COPY backend/data/demo_cache ./backend/data/demo_cache
COPY backend/data/media/rcb-mi.mp4 ./backend/data/media/rcb-mi.mp4
COPY --from=frontend /app/frontend/dist ./frontend/dist
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
