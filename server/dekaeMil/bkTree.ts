/**
 * Burkhard-Keller (BK) Tree: Exact Discrete Metric Space for Deterministic Typo Reconciliation
 * Zero probabilistic guessing. Uses exact Levenshtein distance metrics in O(log N) time.
 */

export function levenshteinDistance(a: string, b: string): number {
  const s1 = a.toLowerCase().trim();
  const s2 = b.toLowerCase().trim();
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

export interface BKNode {
  word: string;
  canonical: string;
  children: Map<number, BKNode>;
}

export class BKTree {
  root: BKNode | null = null;

  constructor(dictionary: Array<{ variant: string; canonical: string }>) {
    for (const item of dictionary) {
      this.insert(item.variant, item.canonical);
    }
  }

  insert(word: string, canonical: string): void {
    if (!this.root) {
      this.root = { word, canonical, children: new Map() };
      return;
    }

    let curr = this.root;
    while (true) {
      const dist = levenshteinDistance(word, curr.word);
      if (dist === 0) {
        curr.canonical = canonical;
        return;
      }
      const child = curr.children.get(dist);
      if (!child) {
        curr.children.set(dist, { word, canonical, children: new Map() });
        return;
      }
      curr = child;
    }
  }

  /**
   * Search for exact closest canonical term within maximum distance threshold
   */
  search(query: string, maxDistance = 3): { canonical: string; distance: number; matchedWord: string } | null {
    if (!this.root) return null;

    let bestMatch: { canonical: string; distance: number; matchedWord: string } | null = null;
    let minDistance = maxDistance + 1;

    const stack: BKNode[] = [this.root];

    while (stack.length > 0) {
      const node = stack.pop()!;
      const dist = levenshteinDistance(query, node.word);

      if (dist < minDistance) {
        minDistance = dist;
        bestMatch = { canonical: node.canonical, distance: dist, matchedWord: node.word };
      }

      // Triangular inequality pruning: |dist - d(node, query)| <= maxDistance
      for (const [edgeDist, child] of node.children.entries()) {
        if (edgeDist >= dist - maxDistance && edgeDist <= dist + maxDistance) {
          stack.push(child);
        }
      }
    }

    return bestMatch && bestMatch.distance <= maxDistance ? bestMatch : null;
  }
}

/**
 * Enterprise Canonical Column Dictionary
 */
export const CANONICAL_ENTERPRISE_COLUMNS: Array<{ variant: string; canonical: string }> = [
  // Financial Invariants
  { variant: 'invoice_number', canonical: 'invoice_number' },
  { variant: 'inv_num', canonical: 'invoice_number' },
  { variant: 'invoiceno', canonical: 'invoice_number' },
  { variant: 'inv_no', canonical: 'invoice_number' },
  { variant: 'bill_number', canonical: 'invoice_number' },

  { variant: 'client_name', canonical: 'client_name' },
  { variant: 'customer', canonical: 'client_name' },
  { variant: 'cust_name', canonical: 'client_name' },
  { variant: 'client', canonical: 'client_name' },
  { variant: 'account_name', canonical: 'client_name' },

  { variant: 'description', canonical: 'description' },
  { variant: 'desc', canonical: 'description' },
  { variant: 'item_description', canonical: 'description' },
  { variant: 'deliverable', canonical: 'description' },
  { variant: 'item', canonical: 'description' },

  { variant: 'quantity', canonical: 'quantity' },
  { variant: 'qty', canonical: 'quantity' },
  { variant: 'units', canonical: 'quantity' },
  { variant: 'count', canonical: 'quantity' },

  { variant: 'unit_price', canonical: 'unit_price' },
  { variant: 'price', canonical: 'unit_price' },
  { variant: 'rate', canonical: 'unit_price' },
  { variant: 'unt_prc', canonical: 'unit_price' },

  { variant: 'tax_rate_pct', canonical: 'tax_rate_pct' },
  { variant: 'tax_rate', canonical: 'tax_rate_pct' },
  { variant: 'tax_pct', canonical: 'tax_rate_pct' },
  { variant: 'gst_pct', canonical: 'tax_rate_pct' },
  { variant: 'vat_pct', canonical: 'tax_rate_pct' },

  { variant: 'tax_amount', canonical: 'tax_amount' },
  { variant: 'tax', canonical: 'tax_amount' },
  { variant: 'vat', canonical: 'tax_amount' },
  { variant: 'gst', canonical: 'tax_amount' },

  { variant: 'line_total', canonical: 'line_total' },
  { variant: 'total', canonical: 'line_total' },
  { variant: 'amount', canonical: 'line_total' },
  { variant: 'subtotal', canonical: 'line_total' },
  { variant: 'net_amount', canonical: 'line_total' },

  { variant: 'due_date', canonical: 'due_date' },
  { variant: 'duedate', canonical: 'due_date' },
  { variant: 'payment_due', canonical: 'due_date' },
  { variant: 'date', canonical: 'due_date' },

  { variant: 'po_number', canonical: 'po_number' },
  { variant: 'po_num', canonical: 'po_number' },
  { variant: 'purchase_order', canonical: 'po_number' },
];

export const defaultColumnBKTree = new BKTree(CANONICAL_ENTERPRISE_COLUMNS);
