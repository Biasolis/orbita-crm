import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const FP_FILE = path.join(DATA_DIR, 'installation.json');

export function getInstallationId(): string {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  if (fs.existsSync(FP_FILE)) {
    const d = JSON.parse(fs.readFileSync(FP_FILE, 'utf-8'));
    return d.installation_id;
  }

  const id = crypto.randomUUID();
  fs.writeFileSync(FP_FILE, JSON.stringify({ installation_id: id, created_at: new Date().toISOString() }, null, 2));
  return id;
}

export function getFingerprint(): string {
  const id = getInstallationId();
  return crypto.createHash('sha256').update(id).digest('hex').substring(0, 32).toUpperCase();
}
