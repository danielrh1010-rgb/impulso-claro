import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/data/defaults.js';
import {
  exportBackupJson,
  parseImportedBackup
} from '../src/services/storage.js';

describe('storage & backups', () => {
  it('exports valid JSON backup without any Gemini API keys', () => {
    const state = createInitialState() as ReturnType<typeof createInitialState> & {
      apiKey?: string;
      geminiApiKey?: string;
    };
    state.apiKey = 'AIzaSECRET_SHOULD_NOT_EXPORT';
    state.geminiApiKey = 'AIzaSECRET_SHOULD_NOT_EXPORT_2';
    (state.gemini as unknown as Record<string, unknown>).apiKey = 'AIzaSECRET_3';

    const json = exportBackupJson(state);
    expect(json).not.toContain('AIzaSECRET');

    const reimported = parseImportedBackup(json, createInitialState(), 'replace');
    expect(reimported.ok).toBe(true);
    if (reimported.ok) {
      expect(reimported.state.tasks.length).toBe(state.tasks.length);
    }
  });

  it('merges imported tasks without duplicating existing IDs', () => {
    const current = createInitialState();
    const extraState = createInitialState();
    extraState.tasks.push({
      ...current.tasks[0],
      id: 'task-extra-import',
      title: 'Tarea importada nueva'
    });

    const json = exportBackupJson(extraState);
    const merged = parseImportedBackup(json, current, 'merge');
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      expect(merged.state.tasks.length).toBe(current.tasks.length + 1);
      expect(merged.state.tasks.some((t) => t.id === 'task-extra-import')).toBe(true);
    }
  });
});
