#!/bin/sh
# Serves the local model to this Mac only, offline. Stop it with Ctrl+C.
cd "$(dirname "$0")" || exit 1
export HF_HUB_OFFLINE=1
exec "${SEMITA_PYTHON:-.venv/bin/python}" -m mlx_vlm.server --host 127.0.0.1 --port 8010 \
  --model mlx-community/Ministral-3-14B-Instruct-2512-4bit
