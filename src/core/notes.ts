import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export interface VaultEntry {
  id: string;
  pageId: string;
  type: 'highlight' | 'note';
  text: string;
  createdAt: string;
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

function notesFile(vaultDir: string, pageId: string): string {
  return join(vaultDir, 'notes', `${pageId}.json`);
}

async function loadEntries(vaultDir: string, pageId: string): Promise<VaultEntry[]> {
  const p = notesFile(vaultDir, pageId);
  if (!(await exists(p))) return [];
  return JSON.parse(await readFile(p, 'utf8')) as VaultEntry[];
}

async function saveEntries(vaultDir: string, pageId: string, entries: VaultEntry[]): Promise<void> {
  const dir = join(vaultDir, 'notes');
  await mkdir(dir, { recursive: true });
  await writeFile(notesFile(vaultDir, pageId), JSON.stringify(entries, null, 2) + '\n', 'utf8');
}

async function addEntry(vaultDir: string, pageId: string, type: 'highlight' | 'note', text: string): Promise<VaultEntry> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Entry text is required');
  const entries = await loadEntries(vaultDir, pageId);
  const entry: VaultEntry = {
    id: createHash('sha1').update(`${pageId}:${trimmed}:${Date.now()}:${randomUUID()}`).digest('hex').slice(0, 12),
    pageId,
    type,
    text: trimmed,
    createdAt: new Date().toISOString(),
  };
  entries.push(entry);
  await saveEntries(vaultDir, pageId, entries);
  return entry;
}

export function addHighlight(vaultDir: string, pageId: string, text: string): Promise<VaultEntry> {
  return addEntry(vaultDir, pageId, 'highlight', text);
}

export function addNote(vaultDir: string, pageId: string, text: string): Promise<VaultEntry> {
  return addEntry(vaultDir, pageId, 'note', text);
}

export async function listEntries(vaultDir: string, pageId: string): Promise<VaultEntry[]> {
  return await loadEntries(vaultDir, pageId);
}

export async function listHighlights(vaultDir: string, pageId: string): Promise<VaultEntry[]> {
  return (await loadEntries(vaultDir, pageId)).filter(e => e.type === 'highlight');
}

export async function listNotes(vaultDir: string, pageId: string): Promise<VaultEntry[]> {
  return (await loadEntries(vaultDir, pageId)).filter(e => e.type === 'note');
}

export async function deleteEntry(vaultDir: string, pageId: string, entryId: string): Promise<boolean> {
  const entries = await loadEntries(vaultDir, pageId);
  const next = entries.filter(e => e.id !== entryId);
  if (next.length === entries.length) return false;
  await saveEntries(vaultDir, pageId, next);
  return true;
}
