import { cp, mkdir, readFile, writeFile, access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { initVault, type InitVaultResult } from './vault.js';

export interface ExportFolderResult {
  outDir: string;
  files: string[];
}

export interface ImportVaultResult extends InitVaultResult {
  imported: boolean;
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

async function listFiles(dir: string, base = dir): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...await listFiles(p, base));
    } else {
      out.push(p.slice(base.length + 1));
    }
  }
  return out.sort();
}

/** Copy a vault directory into a portable folder (fresh copy). */
export async function exportVaultFolder(vaultDir: string, outDir: string): Promise<ExportFolderResult> {
  if (!(await exists(join(vaultDir, 'manifest.json')))) {
    throw new Error(`Not a vault: ${vaultDir} (missing manifest.json)`);
  }
  if (await exists(outDir)) {
    throw new Error(`Export destination already exists: ${outDir}`);
  }
  await mkdir(outDir, { recursive: true });
  await cp(vaultDir, outDir, { recursive: true });
  const files = await listFiles(outDir);
  return { outDir, files };
}

/** Import a portable vault folder into a destination directory. */
export async function importVault(srcDir: string, destDir: string): Promise<ImportVaultResult> {
  if (!(await exists(join(srcDir, 'manifest.json')))) {
    throw new Error(`Not a vault folder: ${srcDir} (missing manifest.json)`);
  }
  if (await exists(destDir)) {
    throw new Error(`Import destination already exists: ${destDir}`);
  }
  await cp(srcDir, destDir, { recursive: true });
  const result = await initVault(destDir);
  // Normalize manifest vaultDir to the new location
  const manifestPath = join(destDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.vaultDir = destDir;
  manifest.updatedAt = new Date().toISOString();
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { ...result, manifest, imported: true };
}
