#!/usr/bin/env bash
# ==============================================================================
# CipherSuite Stateless Local LLM Inference Server
# Serves Qwen3.5-9B-MLX-4bit with QLoRA Adapters via OpenAI-Compatible API
# Zero-Data-Retention Policy: Request logging suppressed (--log-level ERROR)
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
cd "${PROJECT_ROOT}"

VENV_PYTHON="${PROJECT_ROOT}/ai/.venv/bin/python"

if [[ ! -x "${VENV_PYTHON}" ]]; then
  echo "Error: Python venv not found at ai/.venv. Run setup first." >&2
  exit 1
fi

MODEL="mlx-community/Qwen3.5-9B-MLX-4bit"
ADAPTER_PATH="${PROJECT_ROOT}/ai/adapters/crm-qwen35-9b"
PORT="${PORT:-8080}"
HOST="${HOST:-127.0.0.1}"

echo "=========================================================="
echo "Launching Stateless CRM LLM Server"
echo "Model:                ${MODEL}"
echo "Port:                 ${PORT} (http://${HOST}:${PORT})"
echo "OpenAI Endpoint:      http://${HOST}:${PORT}/v1/chat/completions"
echo "Zero Data Retention:  ENFORCED (Request logging disabled: --log-level ERROR)"
echo "=========================================================="

ARGS=(
  "--model" "${MODEL}"
  "--host" "${HOST}"
  "--port" "${PORT}"
  "--log-level" "ERROR"
)

# Attach adapters if directory exists and contains weights
if [[ -d "${ADAPTER_PATH}" ]] && (ls "${ADAPTER_PATH}"/*.safetensors 1>/dev/null 2>&1 || [[ -f "${ADAPTER_PATH}/adapter_config.json" ]]); then
  echo "Attaching trained QLoRA adapter: ${ADAPTER_PATH}"
  ARGS+=("--adapter-path" "${ADAPTER_PATH}")
else
  echo "Notice: Adapter path not yet populated. Running base model with dynamic RBAC schema injection."
fi

exec "${VENV_PYTHON}" -m mlx_lm server "${ARGS[@]}"
