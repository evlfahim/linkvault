import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

export const VAULT_VERSION = 1;

export interface VaultManifest {
  version: number;
  vaultDir: string;
  createdAt: string;
  updatedAt: string;
}

export interface InitVaultResult {
  vaultDir: string;
  manifest: VaultManifest;
  created: boolean;
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

export async function initVault(dir: string): Promise<InitVaultResult> {
  await mkdir(dir, { recursive: true });
  for (const sub of ['pages', 'notes', 'index']) {
    await mkdir(join(dir, sub), { recursive: true });
  }
  const manifestPath = join(dir, 'manifest.json');
  const now = new Date().toISOString();
  if (await exists(manifestPath)) {
    const existing = JSON.parse(await readFile(manifestPath, 'utf8')) as VaultManifest;
    return { vaultDir: dir, manifest: existing, created: false };
  }
  const manifest: VaultManifest = {
    version: VAULT_VERSION,
    vaultDir: dir,
    createdAt: now,
    updatedAt: now,
  };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { vaultDir: dir, manifest, created: true };
}
