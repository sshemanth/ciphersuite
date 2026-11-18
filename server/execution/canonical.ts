import crypto from 'node:crypto';

/**
 * RFC 8785 compliant canonical JSON serialization.
 * - Keys sorted lexicographically by UTF-16 code units.
 * - Whitespace removed between tokens.
 * - Deterministic representation of numbers, strings, arrays, booleans, and null.
 */
export function canonicalJson(obj: unknown): string {
  if (obj === null || obj === undefined) {
    return 'null';
  }
  if (typeof obj === 'boolean') {
    return obj ? 'true' : 'false';
  }
  if (typeof obj === 'number') {
    if (!Number.isFinite(obj)) {
      return 'null';
    }
    if (Object.is(obj, -0)) {
      return '0';
    }
    return JSON.stringify(obj);
  }
  if (typeof obj === 'string') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    const items = obj.map((item) => canonicalJson(item));
    return `[${items.join(',')}]`;
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj as Record<string, unknown>).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const parts: string[] = [];
    for (const key of keys) {
      const val = (obj as Record<string, unknown>)[key];
      if (val !== undefined && typeof val !== 'function' && typeof val !== 'symbol') {
        parts.push(`${JSON.stringify(key)}:${canonicalJson(val)}`);
      }
    }
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(obj);
}

/**
 * Computes SHA-256 hex digest of UTF-8 string data.
 */
export function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

/**
 * Computes deterministic SHA-256 hash of any arbitrary state record.
 */
export function hashState(state: unknown): string {
  return sha256Hex(canonicalJson(state ?? null));
}

/**
 * Computes deterministic SHA-256 hash of an execution plan's core steps and prompt.
 */
export function calculatePlanHash(plan: { prompt: string; steps: unknown[]; context?: unknown }): string {
  return sha256Hex(
    canonicalJson({
      prompt: plan.prompt.trim(),
      steps: plan.steps,
      ...(plan.context ? { context: plan.context } : {}),
    })
  );
}
