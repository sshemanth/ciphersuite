import { StateDiff } from '../../src/types/execution';
import { canonicalJson } from './canonical';

/**
 * Identifies whether a given key name represents sensitive secret data or PII.
 */
export function isSecretKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (lower === 'modulekey' || lower === 'entitykey' || lower === 'company_id') {
    return false;
  }
  return (
    lower.includes('password') ||
    lower.includes('token') ||
    lower.includes('secret') ||
    /(?:^|_)key(?:$|_)/.test(lower) ||
    lower.includes('api_key')
  );
}

/**
 * Recursively masks sensitive fields in an arbitrary data object.
 */
export function maskSecrets(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => maskSecrets(item));
  }

  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (isSecretKey(key)) {
      result[key] = '[REDACTED_SECRET]';
    } else if (val !== null && typeof val === 'object') {
      result[key] = maskSecrets(val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Computes RFC 6902-style structural diff with secret masking.
 */
export function generateStateDiff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined
): StateDiff[] {
  const diffs: StateDiff[] = [];
  const b = before ?? null;
  const a = after ?? null;

  if (!b && !a) return diffs;

  if (!b && a) {
    const keys = Object.keys(a).sort();
    for (const key of keys) {
      const secret = isSecretKey(key);
      diffs.push({
        op: 'add',
        path: `/${key}`,
        newValue: secret ? '[REDACTED_SECRET]' : maskSecrets(a[key]),
      });
    }
    return diffs;
  }

  if (b && !a) {
    const keys = Object.keys(b).sort();
    for (const key of keys) {
      const secret = isSecretKey(key);
      diffs.push({
        op: 'remove',
        path: `/${key}`,
        oldValue: secret ? '[REDACTED_SECRET]' : maskSecrets(b[key]),
      });
    }
    return diffs;
  }

  if (b && a) {
    const allKeys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).sort();
    for (const key of allKeys) {
      const inB = Object.prototype.hasOwnProperty.call(b, key);
      const inA = Object.prototype.hasOwnProperty.call(a, key);
      const secret = isSecretKey(key);

      const oldRaw = inB ? b[key] : undefined;
      const newRaw = inA ? a[key] : undefined;

      const oldVal = secret && oldRaw !== undefined ? '[REDACTED_SECRET]' : maskSecrets(oldRaw);
      const newVal = secret && newRaw !== undefined ? '[REDACTED_SECRET]' : maskSecrets(newRaw);

      if (!inB && inA) {
        diffs.push({
          op: 'add',
          path: `/${key}`,
          newValue: newVal,
        });
      } else if (inB && !inA) {
        diffs.push({
          op: 'remove',
          path: `/${key}`,
          oldValue: oldVal,
        });
      } else if (inB && inA) {
        if (canonicalJson(oldRaw) !== canonicalJson(newRaw)) {
          diffs.push({
            op: 'replace',
            path: `/${key}`,
            oldValue: oldVal,
            newValue: newVal,
          });
        }
      }
    }
  }

  return diffs;
}
