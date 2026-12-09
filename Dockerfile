FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=8000 \
    RELOAD=0 \
    OUTFIT_DATA_DIR=/app/data \
    OUTFIT_FAVORITES_DIR=/app/data/favorites

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./backend
COPY frontend ./frontend
COPY scripts ./scripts
COPY run.py ./

# Optional: build with --build-arg INSTALL_FONTS=true to bake HD open-source CJK fonts into the image
ARG INSTALL_FONTS=false
RUN if [ "$INSTALL_FONTS" = "true" ]; then python scripts/fetch_fonts.py; fi

RUN mkdir -p /app/data/uploads /app/data/generated /app/data/favorites

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/config', timeout=3)" || exit 1

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
