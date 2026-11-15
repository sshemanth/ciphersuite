#!/usr/bin/env bash
# Explicit destination context only. Never infers/changes the current production context.
set -euo pipefail
: "${KUBE_CONTEXT:?Set an explicit staging context}"
: "${IMAGE:?Set ghcr.io/owner/repo@sha256:...}"
: "${SIGNING_IDENTITY:?Set exact GitHub workflow identity URL including main ref}"
[[ "$IMAGE" =~ @sha256:[a-f0-9]{64}$ ]] || { echo 'Image must be immutable.' >&2; exit 1; }
cosign verify --certificate-identity "$SIGNING_IDENTITY" \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com "$IMAGE" >/dev/null
stage_dir=$(mktemp -d)
trap 'rm -rf "$stage_dir"' EXIT
cp -R deploy/kubernetes/base "$stage_dir/base"
(cd "$stage_dir/base" && kustomize edit set image "ciphersuite=$IMAGE")
kubectl --context "$KUBE_CONTEXT" apply --dry-run=server -k "$stage_dir/base"
kubectl --context "$KUBE_CONTEXT" diff -k "$stage_dir/base" || test "$?" = 1
kubectl --context "$KUBE_CONTEXT" apply -k "$stage_dir/base"
kubectl --context "$KUBE_CONTEXT" -n ciphersuite rollout status deployment/ciphersuite --timeout=180s
