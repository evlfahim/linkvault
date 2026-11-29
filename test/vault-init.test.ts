import { describe, it, expect } from 'vitest';
import { initVault } from '../src/core/vault.js';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('initVault', () => {
  it('creates vault structure and manifest', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'linkvault-'));
    try {
      const result = await initVault(dir);
      expect(result.vaultDir).toBe(dir);
      const entries = await readdir(dir);
      expect(entries).toContain('pages');
      expect(entries).toContain('notes');
      expect(entries).toContain('index');
      const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
      expect(manifest.version).toBe(1);
      expect(manifest.vaultDir).toBe(dir);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('initVault idempotency', () => {
  it('does not overwrite an existing manifest on re-init', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'linkvault-'));
    try {
      const first = await initVault(dir);
      const second = await initVault(dir);
      expect(first.created).toBe(true);
      expect(second.created).toBe(false);
      expect(second.manifest.createdAt).toBe(first.manifest.createdAt);
      const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
      expect(manifest.version).toBe(1);
      expect(manifest.createdAt).toBe(first.manifest.createdAt);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
