import { DatabaseSync } from 'node:sqlite';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ buf[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

export function createZipArchive(files: Array<{ name: string; content: string | Buffer }>): Buffer {
  const fileEntries: Buffer[] = [];
  const cdEntries: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const crc = crc32(dataBuf);
    const size = dataBuf.length;

    // Local file header (30 bytes + name length)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(size, 18);
    lh.writeUInt32LE(size, 22);
    lh.writeUInt16LE(nameBuf.length, 26);

    const localRecord = Buffer.concat([lh, nameBuf, dataBuf]);
    fileEntries.push(localRecord);

    // Central directory header (46 bytes + name length)
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(size, 20);
    cd.writeUInt32LE(size, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);

    cdEntries.push(Buffer.concat([cd, nameBuf]));
    offset += localRecord.length;
  }

  const centralDir = Buffer.concat(cdEntries);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...fileEntries, centralDir, eocd]);
}

export function buildCompanyObsidianVault(
  db: DatabaseSync,
  companyId: string,
  allowedModules: string[] = [],
  isAdmin: boolean = false
): { filename: string; zipBuffer: Buffer } {
  const company = db
    .prepare('SELECT name, slug, industry FROM companies WHERE id = ?')
    .get(companyId) as { name: string; slug: string; industry: string } | undefined;

  const companyName = company?.name ?? 'Company';
  const companySlug = company?.slug ?? 'company';
  const exportDate = new Date().toISOString().slice(0, 10);
  const files: Array<{ name: string; content: string }> = [];

  // 1. Vault README / Index
  files.push({
    name: 'README.md',
    content: `# ${companyName} — Distilled Enterprise Brain

This repository is an exportable **Obsidian Vault** synthesized from CipherSuite daily operations.

- **Knowledge SOPs:** Departmental operational procedures and policies.
- **AI Playbooks:** Tactical rules distilled from winning business patterns.
- **Post-Mortems:** Deal closures, milestone signoffs, and high-velocity escalations.

_Exported on ${exportDate} UTC under tenant isolation._
`,
  });

  // 2. Knowledge Docs (SOPs)
  let kdocs = db
    .prepare('SELECT * FROM knowledge_docs WHERE company_id = ? AND is_published = 1')
    .all(companyId) as Array<{
    id: string;
    department: string;
    title: string;
    markdown_body: string;
    category: string;
    updated_by: string;
    updated_at: string;
  }>;

  if (!isAdmin && allowedModules.length > 0) {
    kdocs = kdocs.filter((doc) => allowedModules.includes(doc.department.toLowerCase()));
  }

  for (const doc of kdocs) {
    const cleanTitle = doc.title.replace(/[/\\?%*:|"<>]/g, '-').trim();
    const content = `---
id: "${doc.id}"
department: "[[${doc.department}]]"
category: "${doc.category}"
updated_by: "${doc.updated_by}"
updated_at: "${doc.updated_at}"
type: "sop_document"
---

# ${doc.title}

${doc.markdown_body}

---
*Verified corporate SOP for [[${doc.department}]] · Author: ${doc.updated_by}*
`;
    files.push({
      name: `Knowledge/${doc.department}/${cleanTitle}.md`,
      content,
    });
  }

  // 3. AI Playbooks (Self-learned tactical rules)
  let playbooks = db
    .prepare("SELECT * FROM ai_playbooks WHERE company_id = ? AND status = 'approved'")
    .all(companyId) as Array<{
    id: string;
    module_name: string;
    rule_text: string;
    confidence_score: number;
    updated_at: string;
  }>;

  if (!isAdmin && allowedModules.length > 0) {
    playbooks = playbooks.filter((pb) => allowedModules.includes(pb.module_name.toLowerCase()));
  }

  for (const pb of playbooks) {
    const content = `---
id: "${pb.id}"
module: "[[${pb.module_name}]]"
confidence_score: ${pb.confidence_score}
updated_at: "${pb.updated_at}"
type: "distilled_playbook"
---

# Tactical Playbook: ${pb.module_name.toUpperCase()}

> **Operational Rule:**
> ${pb.rule_text}

---
*Derived from outcome distillation in [[${pb.module_name}]]. Confidence: ${(pb.confidence_score * 100).toFixed(0)}%*
`;
    files.push({
      name: `Playbooks/${pb.module_name}/${pb.id}.md`,
      content,
    });
  }

  // 4. Closed Won Post-Mortems (from CRM)
  let wonDeals = db
    .prepare("SELECT * FROM crm_deals WHERE company_id = ? AND stage = 'Won'")
    .all(companyId) as Array<{
    id: string;
    title: string;
    account_name: string;
    value: number;
    owner_name: string;
    close_date: string;
  }>;

  if (!isAdmin && !allowedModules.includes('crm')) {
    wonDeals = [];
  }

  for (const deal of wonDeals) {
    const cleanAccount = deal.account_name.replace(/[/\\?%*:|"<>]/g, '-').trim();
    const content = `---
id: "${deal.id}"
account: "[[${deal.account_name}]]"
contract_value: ${deal.value}
lead_owner: "${deal.owner_name}"
close_date: "${deal.close_date}"
type: "win_post_mortem"
---

# Closed Won: ${deal.title}

- **Account:** [[${deal.account_name}]]
- **Contract Value:** $${deal.value.toLocaleString()}
- **Deal Owner:** ${deal.owner_name}
- **Close Date:** ${deal.close_date}

## Retrospective
This account completed legal procurement and converted into an active customer. Operational workflows reference this win for ICP pattern matching.
`;
    files.push({
      name: `PostMortems/${cleanAccount}-${deal.id}.md`,
      content,
    });
  }

  const zipBuffer = createZipArchive(files);
  return {
    filename: `${companySlug}-brain-vault-${exportDate}.zip`,
    zipBuffer,
  };
}
