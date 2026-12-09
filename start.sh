#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "========================================"
echo "  Try it on - Virtual Try-On Workbench"
echo "========================================"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 python3，请先安装 Python 3.10+。"
  exit 1
fi

if [ ! -x ".venv/bin/python" ]; then
  echo "[1/3] 正在创建 Python 虚拟环境 .venv ..."
  python3 -m venv .venv
fi

echo "[2/3] 正在检查并安装依赖包..."
.venv/bin/python -m pip install -q -r requirements.txt

echo "[3/3] 启动服务中（就绪后将自动打开浏览器 http://127.0.0.1:8000）..."
echo "      按 Ctrl+C 可随时停止服务。"
exec .venv/bin/python run.py --open-browser --no-reload
