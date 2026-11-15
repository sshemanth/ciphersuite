import fs from 'node:fs';

export function loadRuntimeSecrets(): void {
  for (const name of ['HYPERSWITCH_API_KEY', 'AI_API_KEY', 'SSO_GATEWAY_SECRET']) {
    const file = process.env[`${name}_FILE`];
    if (file) {
      if (process.env[name]) throw new Error(`Use either ${name} or ${name}_FILE, not both.`);
      const value = fs.readFileSync(file, 'utf8').trim();
      if (!value) throw new Error(`Empty secret file for ${name}.`);
      process.env[name] = value;
    }
  }
}
