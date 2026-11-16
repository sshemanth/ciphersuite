#!/usr/bin/env bash
# ==============================================================================
# CipherSuite QLoRA Fine-Tuning on Apple Silicon (16 GB Unified Memory)
# Model: mlx-community/Qwen3.5-9B-MLX-4bit
# Target: Strictly under 12 GB RAM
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

CONFIG_FILE="${PROJECT_ROOT}/ai/training/mlx_lora_config.yaml"
ADAPTER_DIR="${PROJECT_ROOT}/ai/adapters/crm-qwen35-9b"

echo "=========================================================="
echo "Starting CipherSuite QLoRA Fine-Tuning"
echo "Target Model:   mlx-community/Qwen3.5-9B-MLX-4bit"
echo "Config:         ${CONFIG_FILE}"
echo "Adapter Target: ${ADAPTER_DIR}"
echo "RAM Ceiling:    < 12.0 GB (Optimized for 16 GB Apple Silicon)"
echo "=========================================================="

# Ensure adapter directory exists
mkdir -p "${ADAPTER_DIR}"

# Execute fine-tuning via mlx_lm
"${VENV_PYTHON}" -m mlx_lm lora --config "${CONFIG_FILE}" --train

echo ""
echo "Verifying adapter output..."
if [[ -f "${ADAPTER_DIR}/adapters.safetensors" ]] || [[ -f "${ADAPTER_DIR}/adapter_config.json" ]] || [[ -f "${ADAPTER_DIR}/0000300_adapters.safetensors" ]]; then
  echo "✅ QLoRA adapter weights successfully saved in: ${ADAPTER_DIR}"
  ls -lh "${ADAPTER_DIR}"
else
  echo "⚠️ Note: Check ${ADAPTER_DIR} for iteration checkpoint files."
fi
echo "=========================================================="
