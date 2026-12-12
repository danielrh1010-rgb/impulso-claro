import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STORE_PATH = resolve(__dirname, 'data/sync-store.json');

export interface SyncRecord {
  workspaceId: string;
  updatedAt: string;
  state: Record<string, unknown>;
}

const WORKSPACE_ID_PATTERN = /^[a-zA-Z0-9_-]{3,48}$/;

export function sanitizeWorkspaceId(raw: string): string | null {
  const trimmed = raw.trim();
  return WORKSPACE_ID_PATTERN.test(trimmed) ? trimmed : null;
}

export function stripSecretsFromState(rawState: Record<string, unknown>): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(rawState)) as Record<string, unknown>;
  delete cloned.apiKey;
  delete cloned.geminiApiKey;
  if (cloned.gemini && typeof cloned.gemini === 'object') {
    delete (cloned.gemini as Record<string, unknown>).apiKey;
  }
  return cloned;
}

async function readStore(): Promise<Record<string, SyncRecord>> {
  try {
    const content = await readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(content);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SyncRecord>) : {};
  } catch {
    return {};
  }
}

async function writeStore(store: Record<string, SyncRecord>): Promise<void> {
  await mkdir(dirname(STORE_PATH), { recursive: true });
  await writeFile(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export async function getWorkspaceRecord(workspaceId: string): Promise<SyncRecord | null> {
  const store = await readStore();
  return store[workspaceId] ?? null;
}

export async function saveWorkspaceRecord(
  workspaceId: string,
  rawState: Record<string, unknown>
): Promise<SyncRecord> {
  const store = await readStore();
  const safeState = stripSecretsFromState(rawState);
  const record: SyncRecord = {
    workspaceId,
    updatedAt: new Date().toISOString(),
    state: safeState
  };
  store[workspaceId] = record;
  await writeStore(store);
  return record;
}
