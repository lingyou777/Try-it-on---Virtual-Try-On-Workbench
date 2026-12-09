from __future__ import annotations

import argparse
import os
import socket
import threading
import time
import webbrowser

import uvicorn

from backend.config import HOST, PORT


def _open_browser_when_ready(host: str, port: int) -> None:
    target_host = "127.0.0.1" if host in ("0.0.0.0", "::") else host
    url = f"http://{target_host}:{port}"
    deadline = time.time() + 15.0
    while time.time() < deadline:
        try:
            with socket.create_connection((target_host, port), timeout=0.5):
                webbrowser.open(url)
                return
        except OSError:
            time.sleep(0.25)


def main() -> None:
    parser = argparse.ArgumentParser(description="Start Try it on virtual try-on workbench")
    parser.add_argument("--host", default=HOST, help="Bind host (default from .env or 127.0.0.1)")
    parser.add_argument("--port", type=int, default=PORT, help="Bind port (default from .env or 8000)")
    parser.add_argument(
        "--open-browser",
        action="store_true",
        default=os.getenv("AUTO_OPEN_BROWSER", "0") == "1",
        help="Automatically open browser once server is ready",
    )
    parser.add_argument(
        "--no-reload",
        action="store_true",
        default=os.getenv("RELOAD", "1") == "0",
        help="Disable auto-reload (recommended for production / Docker)",
    )
    args = parser.parse_args()

    if args.open_browser:
        threading.Thread(
            target=_open_browser_when_ready,
            args=(args.host, args.port),
            daemon=True,
        ).start()

    uvicorn.run(
        "backend.main:app",
        host=args.host,
        port=args.port,
        reload=not args.no_reload,
    )


if __name__ == "__main__":
    main()
