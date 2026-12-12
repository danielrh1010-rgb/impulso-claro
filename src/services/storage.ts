import { createInitialState, getLocalDateIso } from '../data/defaults.js';
import type { AppState, SyncStatus } from '../types.js';

const STATE_KEY = 'impulsoClaro:state:v1';
const GEMINI_KEY_STORAGE = 'impulsoClaro:geminiKey';
const IDB_NAME = 'impulsoClaroDB';
const IDB_STORE = 'snapshots';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorStateToIdb(state: AppState): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(state, 'latest');
    db.close();
  } catch {
    db.close();
  }
}

export function sanitizeStateForBackup(state: AppState): AppState {
  const cloned = JSON.parse(JSON.stringify(state)) as AppState & {
    apiKey?: unknown;
    geminiApiKey?: unknown;
  };
  delete cloned.apiKey;
  delete cloned.geminiApiKey;
  if (cloned.gemini && typeof cloned.gemini === 'object') {
    delete (cloned.gemini as unknown as Record<string, unknown>).apiKey;
  }
  return cloned;
}

export function loadLocalState(): AppState {
  const fallback = createInitialState();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    return {
      ...fallback,
      ...parsed,
      categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : fallback.categories,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : fallback.tasks,
      routines: Array.isArray(parsed.routines) ? parsed.routines : fallback.routines,
      moods: Array.isArray(parsed.moods) ? parsed.moods : fallback.moods,
      fortunes: Array.isArray(parsed.fortunes) ? parsed.fortunes : fallback.fortunes,
      routingLogs: Array.isArray(parsed.routingLogs) ? parsed.routingLogs : [],
      preferences: { ...fallback.preferences, ...(parsed.preferences ?? {}) },
      gemini: {
        ...fallback.gemini,
        ...(parsed.gemini ?? {}),
        customModels: {
          ...fallback.gemini.customModels,
          ...(parsed.gemini?.customModels ?? {})
        }
      }
    };
  } catch {
    return fallback;
  }
}

export function saveLocalState(state: AppState): void {
  const safeState = sanitizeStateForBackup({
    ...state,
    updatedAt: new Date().toISOString()
  });
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(safeState));
  } catch {
    // Storage quota or blocked cookies: fail gracefully without crashing UX
  }
  void mirrorStateToIdb(safeState);
}

export function loadGeminiApiKey(sessionOnly = false): string {
  try {
    if (sessionOnly) {
      return sessionStorage.getItem(GEMINI_KEY_STORAGE) ?? '';
    }
    return localStorage.getItem(GEMINI_KEY_STORAGE) ?? sessionStorage.getItem(GEMINI_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(apiKey: string, sessionOnly: boolean): void {
  const trimmed = apiKey.trim();
  try {
    if (!trimmed) {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      sessionStorage.removeItem(GEMINI_KEY_STORAGE);
      return;
    }
    if (sessionOnly) {
      sessionStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
      sessionStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  } catch {
    // Ignore storage denial
  }
}

export function clearGeminiApiKey(): void {
  try {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
    sessionStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // Ignore
  }
}

export function exportBackupJson(state: AppState): string {
  const safe = sanitizeStateForBackup(state);
  const payload = {
    app: 'ImpulsoClaro',
    exportedAt: new Date().toISOString(),
    note: 'Respaldo local exportado sin claves privadas ni API Keys.',
    data: safe
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedBackup(
  rawJson: string,
  currentState: AppState,
  mode: 'replace' | 'merge'
): { ok: true; state: AppState; summary: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as { data?: Partial<AppState> } & Partial<AppState>;
    const candidate = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;

    if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.tasks)) {
      return { ok: false, error: 'El archivo JSON no tiene el formato válido de ImpulsoClaro.' };
    }

    const base = createInitialState();

    if (mode === 'replace') {
      const nextState: AppState = sanitizeStateForBackup({
        ...base,
        ...candidate,
        categories:
          Array.isArray(candidate.categories) && candidate.categories.length > 0
            ? candidate.categories
            : currentState.categories,
        tasks: candidate.tasks ?? [],
        routines: Array.isArray(candidate.routines) ? candidate.routines : [],
        moods: Array.isArray(candidate.moods) ? candidate.moods : [],
        fortunes: Array.isArray(candidate.fortunes) ? candidate.fortunes : [],
        routingLogs: Array.isArray(candidate.routingLogs) ? candidate.routingLogs : [],
        preferences: { ...currentState.preferences, ...(candidate.preferences ?? {}) },
        gemini: {
          ...currentState.gemini,
          ...(candidate.gemini ?? {}),
          customModels: {
            ...currentState.gemini.customModels,
            ...(candidate.gemini?.customModels ?? {})
          }
        }
      });
      return {
        ok: true,
        state: nextState,
        summary: `Respaldo restaurado: ${nextState.tasks.length} tareas y ${nextState.routines.length} rutinas.`
      };
    }

    // Merge mode without duplicates
    const taskIds = new Set(currentState.tasks.map((t) => t.id));
    const newTasks = (candidate.tasks ?? []).filter((t) => t && t.id && !taskIds.has(t.id));

    const routineIds = new Set(currentState.routines.map((r) => r.id));
    const newRoutines = (candidate.routines ?? []).filter((r) => r && r.id && !routineIds.has(r.id));

    const catIds = new Set(currentState.categories.map((c) => c.id));
    const newCats = (candidate.categories ?? []).filter((c) => c && c.id && !catIds.has(c.id));

    const moodIds = new Set(currentState.moods.map((m) => m.id));
    const newMoods = (candidate.moods ?? []).filter((m) => m && m.id && !moodIds.has(m.id));

    const merged = sanitizeStateForBackup({
      ...currentState,
      categories: [...currentState.categories, ...newCats],
      tasks: [...currentState.tasks, ...newTasks],
      routines: [...currentState.routines, ...newRoutines],
      moods: [...currentState.moods, ...newMoods]
    });

    return {
      ok: true,
      state: merged,
      summary: `Combinado: +${newTasks.length} tareas, +${newRoutines.length} rutinas y +${newMoods.length} registros de ánimo.`
    };
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo JSON. Revisa que no esté dañado.' };
  }
}

export function exportTodayMarkdown(state: AppState): string {
  const today = getLocalDateIso(0);
  const todayTasks = state.tasks.filter((t) => t.scheduledDate === today && !t.released);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  const lines: string[] = [
    `# ImpulsoClaro — Plan de hoy (${today})`,
    '',
    '## Tareas del día'
  ];

  if (todayTasks.length === 0) {
    lines.push('- Sin tareas registradas aún.');
  } else {
    for (const t of todayTasks) {
      const cat = catMap.get(t.categoryId);
      const box = t.completed ? 'x' : ' ';
      const timeStr = t.scheduledTime ? ` · ${t.scheduledTime}` : '';
      lines.push(`- [${box}] **${t.title}** (${cat?.name ?? 'General'} · ~${t.estimatedMinutes} min${timeStr})`);
      for (const ms of t.microSteps) {
        lines.push(`  - [${ms.completed ? 'x' : ' '}] ${ms.text} (${ms.estimatedMinutes} min)`);
      }
    }
  }

  const todayMood = state.moods.find((m) => m.date === today);
  if (todayMood) {
    lines.push('', `## Chequeo emocional`, `- Estado: ${todayMood.mood} · Energía ${todayMood.energy}/5`);
    if (todayMood.note) lines.push(`- Nota: ${todayMood.note}`);
  }

  return lines.join('\n');
}

function getSyncBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
}

function isNativeAppWithoutBackend(): boolean {
  if (getSyncBaseUrl()) return false;
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export async function pushSyncState(
  workspaceId: string,
  state: AppState
): Promise<{ status: SyncStatus; updatedAt?: string; message?: string }> {
  if (isNativeAppWithoutBackend()) {
    return { status: 'local', message: 'Guardado seguro en este dispositivo (sin servidor remoto configurado).' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'offline', message: 'Sin conexión: cambios guardados localmente.' };
  }
  try {
    const safeState = sanitizeStateForBackup(state);
    const resp = await fetch(`${getSyncBaseUrl()}/api/sync/${encodeURIComponent(workspaceId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: safeState })
    });
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      return { status: 'error', message: err.error || 'Error al sincronizar.' };
    }
    const json = (await resp.json()) as { updatedAt: string };
    return { status: 'synced', updatedAt: json.updatedAt };
  } catch {
    return { status: 'local', message: 'Guardado localmente (servidor de respaldo no disponible).' };
  }
}

export async function pullSyncState(
  workspaceId: string
): Promise<{ ok: true; state: AppState; updatedAt: string } | { ok: false; message: string }> {
  if (isNativeAppWithoutBackend()) {
    return { ok: false, message: 'Modo dispositivo móvil: usa Exportar/Importar JSON o configura VITE_API_BASE_URL.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'Sin conexión a internet.' };
  }
  try {
    const resp = await fetch(`${getSyncBaseUrl()}/api/sync/${encodeURIComponent(workspaceId)}`);
    if (!resp.ok) {
      const err = (await resp.json().catch(() => ({}))) as { error?: string };
      return { ok: false, message: err.error || 'No se encontró respaldo remoto.' };
    }
    const json = (await resp.json()) as { record: { state: AppState; updatedAt: string } };
    return { ok: true, state: json.record.state, updatedAt: json.record.updatedAt };
  } catch {
    return { ok: false, message: 'No se pudo contactar al servidor de sincronización.' };
  }
}
