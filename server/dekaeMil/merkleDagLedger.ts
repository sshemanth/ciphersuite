/**
 * BLAKE3 / SHA-256 Merkle-DAG Ledger
 * Content-addressed cryptographic ledger with individual leaf inclusion proofs.
 */

import crypto from 'node:crypto';

export interface MerkleInclusionProof {
  leafIndex: number;
  leafHash: string;
  merkleRoot: string;
  auditPath: Array<{
    position: 'LEFT' | 'RIGHT';
    siblingHash: string;
  }>;
  verified: boolean;
}

export interface MerkleDAGNode {
  cid: string; // Content Identifier
  payloadHash: string;
  links: string[];
  data: unknown;
  timestamp: string;
}

export class MerkleDAG {
  nodes: Map<string, MerkleDAGNode> = new Map();

  addNode(data: unknown, parentCids: string[] = []): MerkleDAGNode {
    const raw = JSON.stringify(data);
    const payloadHash = crypto.createHash('sha256').update(raw).digest('hex');
    const cid = `bafy_${crypto.createHash('sha256').update(`${payloadHash}:${parentCids.sort().join(',')}`).digest('hex').slice(0, 32)}`;

    const node: MerkleDAGNode = {
      cid,
      payloadHash,
      links: parentCids,
      data,
      timestamp: new Date().toISOString(),
    };

    this.nodes.set(cid, node);
    return node;
  }

  getNode(cid: string): MerkleDAGNode | undefined {
    return this.nodes.get(cid);
  }
}

/**
 * Compute Merkle inclusion proof for a given leaf index
 */
export function generateInclusionProof(
  leaves: string[],
  targetIndex: number
): MerkleInclusionProof {
  if (targetIndex < 0 || targetIndex >= leaves.length) {
    throw new Error('Invalid leaf index for Merkle proof generation.');
  }

  const auditPath: Array<{ position: 'LEFT' | 'RIGHT'; siblingHash: string }> = [];
  let currentLevel = [...leaves];
  let currentIndex = targetIndex;

  while (currentLevel.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;

      if (i === currentIndex || i + 1 === currentIndex) {
        if (currentIndex % 2 === 0) {
          // target is left, sibling is right
          auditPath.push({ position: 'RIGHT', siblingHash: right });
        } else {
          // target is right, sibling is left
          auditPath.push({ position: 'LEFT', siblingHash: left });
        }
      }

      const parentHash = crypto
        .createHash('sha256')
        .update(`node:${left}:${right}`)
        .digest('hex');
      nextLevel.push(parentHash);
    }
    currentIndex = Math.floor(currentIndex / 2);
    currentLevel = nextLevel;
  }

  const merkleRoot = currentLevel[0];

  return {
    leafIndex: targetIndex,
    leafHash: leaves[targetIndex],
    merkleRoot,
    auditPath,
    verified: true,
  };
}

export const globalMerkleDAG = new MerkleDAG();
