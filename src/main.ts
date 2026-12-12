import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';

import { renderAgendaView } from './components/agendaView.js';
import { type FocusSessionState, renderFocusDialogContent } from './components/focusModal.js';
import { renderNewTaskDialogContent } from './components/newTaskModal.js';
import { renderRoutinesView } from './components/routinesView.js';
import {
  renderSettingsDialogContent,
  type SettingsTab,
  type SettingsViewMeta
} from './components/settingsModal.js';
import { renderTodayView, type TodayViewMeta } from './components/todayView.js';
import { renderWellbeingView } from './components/wellbeingView.js';
import { createInitialState, getLocalDateIso, MOOD_META, TONE_LABELS } from './data/defaults.js';
import {
  isCapacitorNative,
  runSmartCapture,
  runSmartFortune,
  runSmartMicroSteps,
  runSmartReplan,
  selectModelForTask,
  testGeminiApiConnection
} from './services/geminiRouter.js';
import { buildToneEncouragement, createMicroStepId, toMicroSteps } from './services/localNlp.js';
import {
  clearGeminiApiKey,
  exportBackupJson,
  exportTodayMarkdown,
  loadGeminiApiKey,
  loadLocalState,
  parseImportedBackup,
  pullSyncState,
  pushSyncState,
  saveGeminiApiKey,
  saveLocalState
} from './services/storage.js';
import { startAudioClipCapture, startLiveDictation } from './services/voice.js';
import type {
  AiTone,
  AppState,
  EnergyLevel,
  GeminiModelId,
  MoodType,
  RoutingLogEntry,
  RoutingMode,
  RoutingTaskType,
  Task,
  ThemeMode,
  TimeSlot
} from './types.js';
import {
  attachImeSafeEnter,
  closeTopLayer,
  escapeHtml,
  formatDateEs,
  setupAccessibleDialog,
  syncAriaValidation,
  updateFieldAriaState
} from './utils/dialogHelpers.js';

type ActiveView = 'today' | 'agenda' | 'routines' | 'wellbeing';

interface ToastItem {
  id: string;
  text: string;
  undoLabel?: string;
  onUndo?: () => void;
}

let state: AppState = loadLocalState();
let activeView: ActiveView = 'today';
let selectedAgendaDate = getLocalDateIso(0);
let apiKey = loadGeminiApiKey(state.gemini.sessionOnlyKey);

const todayMeta: TodayViewMeta = {
  captureDraft: '',
  captureBusy: false,
  isDictating: false,
  isRecordingAudio: false,
  expandedTaskIds: new Set<string>(),
  breakingDownTaskIds: new Set<string>(),
  lastCoachNote: '',
  lastRouteBadge: '',
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  hasApiKey: apiKey.trim().length > 0
};

const settingsMeta: SettingsViewMeta = {
  activeTab: 'gemini',
  apiKeyDraft: apiKey,
  showApiKey: false,
  testingConnection: false,
  syncStatus: 'local',
  lastSyncMessage: '',
  importMode: 'merge'
};

const focusState: FocusSessionState = {
  taskId: null,
  stepIndex: 0,
  durationSeconds: 5 * 60,
  remainingSeconds: 5 * 60,
  running: false,
  subSplitting: false
};

let focusTimerHandle: ReturnType<typeof setInterval> | null = null;
let stopDictationFn: (() => void) | null = null;
let audioRecorderHandle: Awaited<ReturnType<typeof startAudioClipCapture>> | null = null;
let toasts: ToastItem[] = [];
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function applyThemeToDocument(theme: ThemeMode): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const root = document.documentElement;
  if (theme === 'oscuro') {
    if (meta) meta.content = 'dark';
    root.dataset.palette = 'oscuro';
  } else if (theme === 'claro' || theme === 'salvia' || theme === 'arena') {
    if (meta) meta.content = 'light';
    root.dataset.palette = theme;
  } else {
    if (meta) meta.content = 'light dark';
    delete root.dataset.palette;
  }
}

function showToast(text: string, undo?: { label: string; fn: () => void }): void {
  const id = `toast-${Date.now().toString(36)}`;
  toasts = [...toasts.slice(-2), { id, text, undoLabel: undo?.label, onUndo: undo?.fn }];
  renderToasts();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    renderToasts();
  }, 5200);
}

function commitState(next: AppState, skipCloudSync = false): void {
  state = next;
  saveLocalState(state);
  applyThemeToDocument(state.preferences.theme);
  todayMeta.hasApiKey = apiKey.trim().length > 0;

  if (!skipCloudSync) {
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async () => {
      const res = await pushSyncState(state.preferences.workspaceId, state);
      settingsMeta.syncStatus = res.status;
      if (res.updatedAt) {
        settingsMeta.lastSyncMessage = `Última copia ${new Date(res.updatedAt).toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit'
        })}`;
      } else if (res.message) {
        settingsMeta.lastSyncMessage = res.message;
      }
      renderHeaderStatus();
      const settingsDialog = document.getElementById('settings-dialog') as HTMLDialogElement | null;
      if (settingsDialog?.open && settingsMeta.activeTab === 'data') {
        settingsDialog.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      }
    }, 850);
  }
}

function appendLog(log: RoutingLogEntry): void {
  state = {
    ...state,
    routingLogs: [...state.routingLogs.slice(-24), log]
  };
  saveLocalState(state);
}

function renderToasts(): void {
  const container = document.getElementById('toast-container');
  if (!container) return;
  container.innerHTML = toasts
    .map(
      (t) => `
      <div class="toast" role="status">
        <span>${escapeHtml(t.text)}</span>
        ${
          t.undoLabel
            ? `<button type="button" class="btn btn-sm" style="background:var(--accent-primary);color:var(--accent-primary-ink);" data-action="toast-undo" data-toast-id="${t.id}">${escapeHtml(t.undoLabel)}</button>`
            : ''
        }
      </div>
    `
    )
    .join('');
}

function renderHeaderStatus(): void {
  const pill = document.getElementById('top-ai-status-pill');
  if (!pill) return;
  if (!todayMeta.isOnline) {
    pill.className = 'status-pill is-warn';
    pill.innerHTML = `<span class="status-dot"></span><span>Sin conexión · Local</span>`;
    return;
  }
  if (!apiKey.trim()) {
    pill.className = 'status-pill';
    pill.innerHTML = `<span class="status-dot"></span><span>IA local lista · Conectar Gemini</span>`;
    return;
  }
  const st = state.gemini.lastTestStatus;
  if (st === 'connected') {
    pill.className = 'status-pill is-ok';
    pill.innerHTML = `<span class="status-dot"></span><span>Gemini conectada</span>`;
  } else if (st === 'invalid_key') {
    pill.className = 'status-pill is-error';
    pill.innerHTML = `<span class="status-dot"></span><span>Clave Gemini inválida</span>`;
  } else if (st === 'quota_exceeded') {
    pill.className = 'status-pill is-warn';
    pill.innerHTML = `<span class="status-dot"></span><span>Cuota Gemini pausada</span>`;
  } else {
    pill.className = 'status-pill';
    pill.innerHTML = `<span class="status-dot"></span><span>Gemini guardada</span>`;
  }
}

function renderShellAndView(): void {
  const root = document.getElementById('app');
  if (!root) return;

  const todayIso = getLocalDateIso(0);
  const pendingTodayCount = state.tasks.filter(
    (t) => t.scheduledDate === todayIso && !t.completed && !t.released
  ).length;

  const navItems: Array<{ id: ActiveView; label: string; icon: string; count?: number }> = [
    { id: 'today', label: 'Hoy', icon: '☀️', count: pendingTodayCount },
    { id: 'agenda', label: 'Agenda', icon: '🗓️' },
    { id: 'routines', label: 'Rutinas', icon: '🔁', count: state.routines.length },
    { id: 'wellbeing', label: 'Bienestar', icon: '🥠' }
  ];

  let viewHtml = '';
  if (activeView === 'today') viewHtml = renderTodayView(state, todayMeta);
  else if (activeView === 'agenda') viewHtml = renderAgendaView(state, selectedAgendaDate);
  else if (activeView === 'routines') viewHtml = renderRoutinesView(state);
  else viewHtml = renderWellbeingView(state);

  const existingDialogsOpen = {
    focus: (document.getElementById('focus-dialog') as HTMLDialogElement | null)?.open ?? false,
    settings: (document.getElementById('settings-dialog') as HTMLDialogElement | null)?.open ?? false,
    newTask: (document.getElementById('new-task-dialog') as HTMLDialogElement | null)?.open ?? false
  };

  if (!document.getElementById('main-workspace')) {
    root.innerHTML = `
      <div class="app-shell">
        <aside class="sidebar" aria-label="Navegación principal">
          <div>
            <div class="brand-lockup">
              <div class="brand-mark" aria-hidden="true">✦</div>
              <div>
                <div class="brand-title">ImpulsoClaro</div>
                <div class="brand-sub">Del ruido mental al primer paso</div>
              </div>
            </div>
            <nav class="nav-list" id="desktop-nav"></nav>
          </div>

          <div class="sidebar-footer">
            <button type="button" id="sidebar-settings-btn" class="btn btn-secondary" style="width:100%;justify-content:flex-start;" data-action="open-settings" data-tab="gemini">
              ⚙️ Ajustes y Gemini API
            </button>
            <div style="font-size:0.76rem;color:var(--ink-muted);padding:0 0.25rem;">
              Tono: <strong id="sidebar-tone-name"></strong>
            </div>
          </div>
        </aside>

        <div class="main-area">
          <header class="topbar">
            <div class="topbar-left">
              <span class="topbar-mobile-brand">✦ ImpulsoClaro</span>
              <span class="topbar-date">${escapeHtml(formatDateEs(todayIso))}</span>
            </div>
            <div class="topbar-actions">
              <button
                type="button"
                id="top-ai-status-pill"
                class="status-pill"
                data-action="open-settings"
                data-tab="gemini"
              ></button>
              <button
                type="button"
                id="topbar-settings-btn"
                class="btn btn-secondary btn-sm"
                data-action="open-settings"
                data-tab="gemini"
              >
                Ajustes / IA
              </button>
            </div>
          </header>

          <main id="main-workspace" class="main-content" tabindex="-1"></main>
        </div>

        <nav class="mobile-nav" id="mobile-nav" aria-label="Navegación móvil"></nav>
      </div>

      <dialog id="focus-dialog" class="ic-dialog" closedby="any" aria-labelledby="focus-dialog-title"></dialog>
      <dialog id="settings-dialog" class="ic-dialog" closedby="any" aria-labelledby="settings-dialog-title"></dialog>
      <dialog id="new-task-dialog" class="ic-dialog" closedby="any" aria-labelledby="new-task-dialog-title"></dialog>
      <div id="toast-container" class="toast-container" aria-live="polite"></div>
    `;

    ['focus-dialog', 'settings-dialog', 'new-task-dialog'].forEach((id) => {
      const dlg = document.getElementById(id) as HTMLDialogElement | null;
      if (dlg) setupAccessibleDialog(dlg);
    });
  }

  const desktopNav = document.getElementById('desktop-nav');
  if (desktopNav) {
    desktopNav.innerHTML = navItems
      .map(
        (item) => `
      <button
        type="button"
        class="nav-btn"
        aria-current="${activeView === item.id ? 'page' : 'false'}"
        data-action="navigate"
        data-view="${item.id}"
      >
        <span aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
        ${typeof item.count === 'number' ? `<span class="nav-count">${item.count}</span>` : ''}
      </button>
    `
      )
      .join('');
  }

  const mobileNav = document.getElementById('mobile-nav');
  if (mobileNav) {
    mobileNav.innerHTML = navItems
      .map(
        (item) => `
      <button
        type="button"
        class="mobile-nav-btn"
        aria-current="${activeView === item.id ? 'page' : 'false'}"
        data-action="navigate"
        data-view="${item.id}"
      >
        <span aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
      </button>
    `
      )
      .join('');
  }

  const toneEl = document.getElementById('sidebar-tone-name');
  if (toneEl) toneEl.textContent = TONE_LABELS[state.preferences.tone].name;

  renderHeaderStatus();

  const mainEl = document.getElementById('main-workspace');
  if (mainEl) {
    mainEl.innerHTML = viewHtml;
    wireViewSpecificElements();
    syncAriaValidation(mainEl);
  }

  if (existingDialogsOpen.focus) {
    const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
    const task = state.tasks.find((t) => t.id === focusState.taskId);
    dlg.innerHTML = renderFocusDialogContent(task, focusState);
  }
  if (existingDialogsOpen.settings) {
    const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
    dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
  }
  if (existingDialogsOpen.newTask) {
    const dlg = document.getElementById('new-task-dialog') as HTMLDialogElement;
    syncAriaValidation(dlg);
  }
}

function wireViewSpecificElements(): void {
  const captureForm = document.getElementById('quick-capture-form') as HTMLFormElement | null;
  const captureInput = document.getElementById('quick-capture-input') as HTMLTextAreaElement | null;
  if (captureForm && captureInput) {
    attachImeSafeEnter(captureInput, captureForm);
    captureInput.addEventListener('input', () => {
      todayMeta.captureDraft = captureInput.value;
      const hint = document.getElementById('capture-route-hint');
      if (hint) {
        const plan = selectModelForTask('quick_capture', state.gemini, todayMeta.captureDraft);
        hint.textContent = !todayMeta.isOnline
          ? 'Sin conexión -> Motor local'
          : apiKey.trim()
            ? `Ruta prevista: ${plan.model}`
            : 'Sin API Key -> Motor local';
      }
    });
  }

  const energySlider = document.getElementById('mood-energy-range') as HTMLInputElement | null;
  const energyReadout = document.getElementById('mood-energy-readout');
  if (energySlider && energyReadout) {
    energySlider.addEventListener('input', () => {
      energyReadout.textContent = `${energySlider.value}/5`;
    });
  }
}

function openFocusModalForTask(taskId: string): void {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const pendingSteps = task.microSteps.filter((s) => !s.completed);
  const firstMins = pendingSteps[0]?.estimatedMinutes ?? Math.min(15, task.estimatedMinutes || 5);
  focusState.taskId = taskId;
  focusState.stepIndex = 0;
  focusState.durationSeconds = firstMins * 60;
  focusState.remainingSeconds = firstMins * 60;
  focusState.running = false;
  focusState.subSplitting = false;
  if (focusTimerHandle) {
    clearInterval(focusTimerHandle);
    focusTimerHandle = null;
  }

  const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
  dlg.innerHTML = renderFocusDialogContent(task, focusState);
  dlg.showModal();
}

function openSettingsModal(tab: SettingsTab = 'gemini'): void {
  settingsMeta.activeTab = tab;
  settingsMeta.apiKeyDraft = apiKey;
  const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
  dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
  dlg.showModal();
}

function openNewTaskModal(): void {
  const dlg = document.getElementById('new-task-dialog') as HTMLDialogElement;
  const defDate = activeView === 'agenda' ? selectedAgendaDate : getLocalDateIso(0);
  dlg.innerHTML = renderNewTaskDialogContent(state, defDate);
  syncAriaValidation(dlg);
  dlg.showModal();
}

function toggleFocusTimer(): void {
  if (focusState.running) {
    focusState.running = false;
    if (focusTimerHandle) {
      clearInterval(focusTimerHandle);
      focusTimerHandle = null;
    }
  } else {
    focusState.running = true;
    focusTimerHandle = setInterval(() => {
      if (focusState.remainingSeconds > 0) {
        focusState.remainingSeconds -= 1;
        const readout = document.getElementById('focus-timer-readout');
        if (readout) {
          const m = String(Math.floor(focusState.remainingSeconds / 60)).padStart(2, '0');
          const s = String(focusState.remainingSeconds % 60).padStart(2, '0');
          readout.textContent = `${m}:${s}`;
        }
        const dlg = document.getElementById('focus-dialog') as HTMLDialogElement | null;
        if (dlg?.open && focusState.remainingSeconds % 5 === 0) {
          const task = state.tasks.find((t) => t.id === focusState.taskId);
          dlg.innerHTML = renderFocusDialogContent(task, focusState);
        }
      } else {
        focusState.running = false;
        if (focusTimerHandle) {
          clearInterval(focusTimerHandle);
          focusTimerHandle = null;
        }
        showToast('Bloque terminado. Si quieres, marca este paso como completado.');
      }
    }, 1000);
  }

  const dlg = document.getElementById('focus-dialog') as HTMLDialogElement | null;
  if (dlg?.open) {
    const task = state.tasks.find((t) => t.id === focusState.taskId);
    dlg.innerHTML = renderFocusDialogContent(task, focusState);
  }
}

async function handleQuickCaptureSubmit(audioClip?: { data: string; mime_type: string }): Promise<void> {
  const raw = todayMeta.captureDraft.trim();
  if (!raw && !audioClip) {
    showToast('Escribe o dicta una idea primero.');
    return;
  }
  todayMeta.captureBusy = true;
  renderShellAndView();

  try {
    const res = await runSmartCapture(raw, state, apiKey, audioClip);
    appendLog(res.log);

    if (res.tasks.length === 0) {
      todayMeta.lastCoachNote = 'No identifiqué una acción clara; prueba agregando un verbo corto.';
      showToast(todayMeta.lastCoachNote);
      return;
    }

    const nowIso = new Date().toISOString();
    const created: Task[] = res.tasks.map((pt, idx) => ({
      id: `task-${Date.now().toString(36)}-${idx}`,
      title: pt.title,
      categoryId: pt.categoryId,
      scheduledDate: pt.scheduledDate,
      timeSlot: pt.timeSlot,
      scheduledTime: pt.scheduledTime,
      estimatedMinutes: pt.estimatedMinutes,
      energy: pt.energy,
      completed: false,
      rescheduleCount: 0,
      source: res.log.source === 'gemini' ? 'gemini' : 'local_nlp',
      createdAt: nowIso,
      updatedAt: nowIso,
      microSteps: pt.microSteps
        ? pt.microSteps.map((s) => ({
            id: createMicroStepId(),
            text: s,
            estimatedMinutes: 3,
            completed: false
          }))
        : []
    }));

    todayMeta.captureDraft = '';
    todayMeta.lastCoachNote = `${res.coachNote} (+${created.length} ${created.length === 1 ? 'tarea' : 'tareas'})`;
    todayMeta.lastRouteBadge =
      res.log.source === 'gemini' ? `Gemini: ${res.log.modelUsed}` : 'Motor local';

    const prevTasks = state.tasks;
    commitState({
      ...state,
      tasks: [...created, ...state.tasks]
    });
    showToast(`Añadidas ${created.length} tareas sin fricción.`, {
      label: 'Deshacer',
      fn: () => {
        commitState({ ...state, tasks: prevTasks });
        renderShellAndView();
      }
    });
  } finally {
    todayMeta.captureBusy = false;
    renderShellAndView();
  }
}

async function handleBreakdownTask(taskId: string): Promise<void> {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  todayMeta.breakingDownTaskIds.add(taskId);
  todayMeta.expandedTaskIds.add(taskId);
  renderShellAndView();

  try {
    const res = await runSmartMicroSteps(task, state, apiKey);
    appendLog(res.log);
    const steps = toMicroSteps(res.steps);

    commitState({
      ...state,
      tasks: state.tasks.map((t) =>
        t.id === taskId ? { ...t, microSteps: steps, updatedAt: new Date().toISOString() } : t
      )
    });

    todayMeta.lastCoachNote = res.encouragement;
    todayMeta.lastRouteBadge =
      res.log.source === 'gemini' ? `Gemini: ${res.log.modelUsed}` : 'Motor local';
    showToast(res.encouragement);
  } finally {
    todayMeta.breakingDownTaskIds.delete(taskId);
    renderShellAndView();
  }
}

async function handleFocusMakeSmaller(taskId: string, stepId: string): Promise<void> {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const targetStep = task.microSteps.find((s) => s.id === stepId);

  focusState.subSplitting = true;
  const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
  dlg.innerHTML = renderFocusDialogContent(task, focusState);

  try {
    const res = await runSmartMicroSteps(
      task,
      state,
      apiKey,
      targetStep ? targetStep.text : task.title
    );
    appendLog(res.log);
    const tinySteps = toMicroSteps(res.steps);

    let nextMicroSteps = [...task.microSteps];
    if (targetStep) {
      const idx = nextMicroSteps.findIndex((s) => s.id === stepId);
      nextMicroSteps.splice(idx, 1, ...tinySteps);
    } else {
      nextMicroSteps = tinySteps;
    }

    commitState({
      ...state,
      tasks: state.tasks.map((t) =>
        t.id === taskId ? { ...t, microSteps: nextMicroSteps, updatedAt: new Date().toISOString() } : t
      )
    });

    focusState.stepIndex = 0;
    const firstMins = tinySteps[0]?.estimatedMinutes ?? 2;
    focusState.durationSeconds = firstMins * 60;
    focusState.remainingSeconds = firstMins * 60;
    focusState.running = false;
    if (focusTimerHandle) {
      clearInterval(focusTimerHandle);
      focusTimerHandle = null;
    }
    showToast(res.encouragement);
  } finally {
    focusState.subSplitting = false;
    const updatedTask = state.tasks.find((t) => t.id === taskId);
    if (dlg.open) {
      dlg.innerHTML = renderFocusDialogContent(updatedTask, focusState);
    }
    renderShellAndView();
  }
}

async function handleCrackFortune(): Promise<void> {
  const todayIso = getLocalDateIso(0);
  const res = await runSmartFortune(state, apiKey);
  appendLog(res.log);

  const entry = {
    id: `fortune-${Date.now().toString(36)}`,
    date: todayIso,
    cracked: true,
    crackedAt: new Date().toISOString(),
    message: res.message,
    challenge: res.challenge,
    tone: res.tone,
    source: res.source
  };

  const withoutToday = state.fortunes.filter((f) => f.date !== todayIso);
  commitState({
    ...state,
    fortunes: [...withoutToday, entry]
  });
  showToast('🥠 Galleta abierta: llévate una idea amable para hoy.');
  renderShellAndView();
}

async function handleReplanDay(): Promise<void> {
  const todayIso = getLocalDateIso(0);
  const targetDate = activeView === 'agenda' ? selectedAgendaDate : todayIso;
  const dayTasks = state.tasks.filter((t) => t.scheduledDate === targetDate && !t.released);
  const res = await runSmartReplan(dayTasks, state, apiKey);
  appendLog(res.log);

  const slotMap = new Map(res.slotUpdates.map((u) => [u.id, u.timeSlot]));
  const orderMap = new Map(res.reorderedIds.map((id, idx) => [id, idx]));

  const updatedTasks = state.tasks.map((t) => {
    const newSlot = slotMap.get(t.id);
    return newSlot ? { ...t, timeSlot: newSlot, updatedAt: new Date().toISOString() } : t;
  });

  updatedTasks.sort((a, b) => {
    const oa = orderMap.get(a.id);
    const ob = orderMap.get(b.id);
    if (oa !== undefined && ob !== undefined) return oa - ob;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    return 0;
  });

  commitState({ ...state, tasks: updatedTasks });
  todayMeta.lastCoachNote = res.coachMessage;
  showToast(res.coachMessage);
  renderShellAndView();
}

function logMoodQuick(mood: MoodType, energy?: number, note?: string): void {
  const todayIso = getLocalDateIso(0);
  const existing = state.moods.find((m) => m.date === todayIso);
  const derivedEnergy =
    energy ??
    (mood === 'radiante'
      ? 5
      : mood === 'enfocado'
        ? 4
        : mood === 'neutral'
          ? 3
          : 2);

  const nextEntry = {
    id: existing?.id ?? `mood-${Date.now().toString(36)}`,
    date: todayIso,
    timestamp: new Date().toISOString(),
    mood,
    energy: derivedEnergy,
    note: note !== undefined ? note : existing?.note
  };

  const nextMoods = [...state.moods.filter((m) => m.date !== todayIso), nextEntry];
  let nextPrefs = state.preferences;

  if ((mood === 'saturado' || mood === 'baja_bateria') && !state.preferences.lightViewMode) {
    nextPrefs = { ...state.preferences, lightViewMode: true };
    showToast(`${MOOD_META[mood].emoji} Activamos Vista Ligera (Top 3) para cuidar tu calma.`);
  } else {
    showToast(`${MOOD_META[mood].emoji} Ánimo guardado: ${MOOD_META[mood].label}.`);
  }

  commitState({
    ...state,
    moods: nextMoods,
    preferences: nextPrefs
  });
  renderShellAndView();
}

function bindGlobalListeners(): void {
  document.addEventListener('click', async (event) => {
    const target = event.target as HTMLElement | null;
    const actionEl = target?.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;

    if (action === 'navigate') {
      activeView = (actionEl.dataset.view as ActiveView) || 'today';
      renderShellAndView();
      return;
    }

    if (action === 'open-settings') {
      const tab = (actionEl.dataset.tab as SettingsTab) || 'gemini';
      openSettingsModal(tab);
      return;
    }

    if (action === 'close-settings') {
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      await closeTopLayer(dlg);
      return;
    }

    if (action === 'switch-settings-tab') {
      settingsMeta.activeTab = (actionEl.dataset.tab as SettingsTab) || 'gemini';
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      return;
    }

    if (action === 'toggle-show-api-key') {
      settingsMeta.showApiKey = !settingsMeta.showApiKey;
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      return;
    }

    if (action === 'save-api-key') {
      apiKey = settingsMeta.apiKeyDraft.trim();
      saveGeminiApiKey(apiKey, state.gemini.sessionOnlyKey);
      commitState({
        ...state,
        gemini: {
          ...state.gemini,
          lastTestStatus: apiKey ? state.gemini.lastTestStatus : 'unconfigured',
          lastTestMessage: apiKey
            ? 'Clave guardada localmente. Pulsa "Probar conexión" para verificarla.'
            : 'Clave eliminada.'
        }
      });
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      showToast(apiKey ? 'Gemini API Key guardada de forma local.' : 'Clave limpiada.');
      return;
    }

    if (action === 'clear-api-key') {
      apiKey = '';
      settingsMeta.apiKeyDraft = '';
      clearGeminiApiKey();
      commitState({
        ...state,
        gemini: {
          ...state.gemini,
          lastTestStatus: 'unconfigured',
          lastTestMessage: 'Clave eliminada. El planificador sigue operando con motor local.',
          lastTestLatencyMs: undefined
        }
      });
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      showToast('API Key borrada del navegador.');
      return;
    }

    if (action === 'test-gemini-connection') {
      apiKey = settingsMeta.apiKeyDraft.trim();
      saveGeminiApiKey(apiKey, state.gemini.sessionOnlyKey);
      settingsMeta.testingConnection = true;
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);

      const result = await testGeminiApiConnection(apiKey);
      settingsMeta.testingConnection = false;
      commitState({
        ...state,
        gemini: {
          ...state.gemini,
          lastTestStatus: result.status,
          lastTestedAt: new Date().toISOString(),
          lastTestMessage: `${result.message}${result.hint ? ` ${result.hint}` : ''}`,
          lastTestLatencyMs: result.latencyMs
        }
      });

      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      showToast(result.message);
      return;
    }

    if (action === 'set-routing-mode') {
      const mode = actionEl.dataset.mode as RoutingMode;
      commitState({ ...state, gemini: { ...state.gemini, routingMode: mode } });
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      return;
    }

    if (action === 'set-tone') {
      const tone = actionEl.dataset.tone as AiTone;
      commitState({ ...state, preferences: { ...state.preferences, tone } });
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      showToast(`Tono cambiado a ${TONE_LABELS[tone].name}.`);
      return;
    }

    if (action === 'set-theme') {
      const theme = actionEl.dataset.theme as ThemeMode;
      commitState({ ...state, preferences: { ...state.preferences, theme } });
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      return;
    }

    if (action === 'toggle-light-view') {
      commitState({
        ...state,
        preferences: { ...state.preferences, lightViewMode: !state.preferences.lightViewMode }
      });
      renderShellAndView();
      return;
    }

    if (action === 'fill-example') {
      todayMeta.captureDraft = actionEl.dataset.text || '';
      renderShellAndView();
      document.getElementById('quick-capture-input')?.focus();
      return;
    }

    if (action === 'toggle-dictation') {
      if (todayMeta.isDictating && stopDictationFn) {
        stopDictationFn();
        stopDictationFn = null;
        todayMeta.isDictating = false;
        renderShellAndView();
        return;
      }
      todayMeta.isDictating = true;
      renderShellAndView();
      stopDictationFn = startLiveDictation({
        onTranscript: (text) => {
          todayMeta.captureDraft = text;
          const area = document.getElementById('quick-capture-input') as HTMLTextAreaElement | null;
          if (area) area.value = text;
        },
        onError: (msg) => {
          todayMeta.isDictating = false;
          stopDictationFn = null;
          showToast(msg);
          renderShellAndView();
        },
        onEnd: () => {
          todayMeta.isDictating = false;
          stopDictationFn = null;
          renderShellAndView();
        }
      });
      return;
    }

    if (action === 'toggle-audio-clip') {
      if (todayMeta.isRecordingAudio && audioRecorderHandle) {
        todayMeta.isRecordingAudio = false;
        const clip = await audioRecorderHandle.stopAndEncode();
        audioRecorderHandle = null;
        await handleQuickCaptureSubmit(clip);
        return;
      }
      try {
        audioRecorderHandle = await startAudioClipCapture();
        todayMeta.isRecordingAudio = true;
        renderShellAndView();
        showToast('Grabando nota de voz... vuelve a pulsar para convertir en plan.');
      } catch {
        todayMeta.isRecordingAudio = false;
        showToast('No se pudo acceder al micrófono para grabar audio.');
      }
      return;
    }

    if (action === 'toggle-task') {
      const id = actionEl.dataset.taskId;
      const targetTask = state.tasks.find((t) => t.id === id);
      if (!targetTask) return;
      const nextDone = !targetTask.completed;
      commitState({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: nextDone,
                completedAt: nextDone ? new Date().toISOString() : undefined,
                updatedAt: new Date().toISOString()
              }
            : t
        )
      });
      if (nextDone) {
        showToast(buildToneEncouragement(state.preferences.tone, 'task_done'));
      }
      renderShellAndView();
      return;
    }

    if (action === 'toggle-microstep') {
      const taskId = actionEl.dataset.taskId;
      const stepId = actionEl.dataset.stepId;
      commitState({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                microSteps: t.microSteps.map((s) =>
                  s.id === stepId ? { ...s, completed: !s.completed } : s
                ),
                updatedAt: new Date().toISOString()
              }
            : t
        )
      });
      renderShellAndView();
      return;
    }

    if (action === 'breakdown-task') {
      const taskId = actionEl.dataset.taskId;
      if (taskId) await handleBreakdownTask(taskId);
      return;
    }

    if (action === 'open-focus') {
      const taskId = actionEl.dataset.taskId;
      if (taskId) openFocusModalForTask(taskId);
      return;
    }

    if (action === 'close-focus') {
      focusState.running = false;
      if (focusTimerHandle) {
        clearInterval(focusTimerHandle);
        focusTimerHandle = null;
      }
      const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
      await closeTopLayer(dlg);
      return;
    }

    if (action === 'set-focus-minutes') {
      const mins = Number(actionEl.dataset.minutes) || 5;
      focusState.durationSeconds = mins * 60;
      focusState.remainingSeconds = mins * 60;
      focusState.running = false;
      if (focusTimerHandle) {
        clearInterval(focusTimerHandle);
        focusTimerHandle = null;
      }
      const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
      const task = state.tasks.find((t) => t.id === focusState.taskId);
      dlg.innerHTML = renderFocusDialogContent(task, focusState);
      return;
    }

    if (action === 'toggle-focus-timer') {
      toggleFocusTimer();
      return;
    }

    if (action === 'focus-next-step') {
      focusState.stepIndex += 1;
      const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
      const task = state.tasks.find((t) => t.id === focusState.taskId);
      dlg.innerHTML = renderFocusDialogContent(task, focusState);
      return;
    }

    if (action === 'focus-make-smaller') {
      const taskId = actionEl.dataset.taskId || '';
      const stepId = actionEl.dataset.stepId || '';
      await handleFocusMakeSmaller(taskId, stepId);
      return;
    }

    if (action === 'focus-complete-step') {
      const taskId = actionEl.dataset.taskId || '';
      const stepId = actionEl.dataset.stepId || '';
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;

      if (stepId) {
        const updatedSteps = task.microSteps.map((s) =>
          s.id === stepId ? { ...s, completed: true } : s
        );
        const allDone = updatedSteps.every((s) => s.completed);
        commitState({
          ...state,
          tasks: state.tasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  microSteps: updatedSteps,
                  completed: allDone ? true : t.completed,
                  updatedAt: new Date().toISOString()
                }
              : t
          )
        });
        showToast(
          buildToneEncouragement(state.preferences.tone, allDone ? 'task_done' : 'step_done')
        );

        const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
        if (allDone) {
          focusState.running = false;
          if (focusTimerHandle) {
            clearInterval(focusTimerHandle);
            focusTimerHandle = null;
          }
          await closeTopLayer(dlg);
        } else {
          const updatedTask = state.tasks.find((t) => t.id === taskId);
          focusState.stepIndex = 0;
          dlg.innerHTML = renderFocusDialogContent(updatedTask, focusState);
        }
      } else {
        commitState({
          ...state,
          tasks: state.tasks.map((t) =>
            t.id === taskId ? { ...t, completed: true, updatedAt: new Date().toISOString() } : t
          )
        });
        showToast(buildToneEncouragement(state.preferences.tone, 'task_done'));
        const dlg = document.getElementById('focus-dialog') as HTMLDialogElement;
        await closeTopLayer(dlg);
      }
      renderShellAndView();
      return;
    }

    if (action === 'bring-today') {
      const id = actionEl.dataset.taskId;
      const todayIso = getLocalDateIso(0);
      commitState({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === id
            ? { ...t, scheduledDate: todayIso, rescheduleCount: t.rescheduleCount + 1 }
            : t
        )
      });
      showToast('Traída a hoy con suavidad.');
      renderShellAndView();
      return;
    }

    if (action === 'reschedule-tomorrow' || action === 'move-task-next-day') {
      const id = actionEl.dataset.taskId;
      const targetTask = state.tasks.find((t) => t.id === id);
      if (!targetTask) return;
      const base = targetTask.scheduledDate >= getLocalDateIso(0) ? targetTask.scheduledDate : getLocalDateIso(0);
      const [y, m, d] = base.split('-').map(Number);
      const nextDt = new Date(y, m - 1, d + 1, 12, 0, 0, 0);
      const nextIso = `${nextDt.getFullYear()}-${String(nextDt.getMonth() + 1).padStart(2, '0')}-${String(nextDt.getDate()).padStart(2, '0')}`;

      const prevTasks = state.tasks;
      commitState({
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === id
            ? { ...t, scheduledDate: nextIso, rescheduleCount: t.rescheduleCount + 1 }
            : t
        )
      });
      showToast(`Movida sin culpa a ${nextIso}.`, {
        label: 'Deshacer',
        fn: () => {
          commitState({ ...state, tasks: prevTasks });
          renderShellAndView();
        }
      });
      renderShellAndView();
      return;
    }

    if (action === 'release-task' || action === 'delete-task') {
      const id = actionEl.dataset.taskId;
      const prevTasks = state.tasks;
      commitState({
        ...state,
        tasks: state.tasks.map((t) => (t.id === id ? { ...t, released: true } : t))
      });
      showToast('Tarea soltada de tu lista.', {
        label: 'Deshacer',
        fn: () => {
          commitState({ ...state, tasks: prevTasks });
          renderShellAndView();
        }
      });
      renderShellAndView();
      return;
    }

    if (action === 'quick-mood') {
      const mood = actionEl.dataset.mood as MoodType;
      if (mood) logMoodQuick(mood);
      return;
    }

    if (action === 'crack-fortune') {
      await handleCrackFortune();
      return;
    }

    if (action === 'toggle-fortune-challenge') {
      const fid = actionEl.dataset.fortuneId;
      commitState({
        ...state,
        fortunes: state.fortunes.map((f) =>
          f.id === fid ? { ...f, challengeCompleted: !f.challengeCompleted } : f
        )
      });
      renderShellAndView();
      return;
    }

    if (action === 'toggle-fortune-fav') {
      const fid = actionEl.dataset.fortuneId;
      commitState({
        ...state,
        fortunes: state.fortunes.map((f) =>
          f.id === fid ? { ...f, savedFavorite: !f.savedFavorite } : f
        )
      });
      renderShellAndView();
      return;
    }

    if (action === 'replan-day') {
      await handleReplanDay();
      return;
    }

    if (action === 'open-new-task') {
      openNewTaskModal();
      return;
    }

    if (action === 'close-new-task') {
      const dlg = document.getElementById('new-task-dialog') as HTMLDialogElement;
      await closeTopLayer(dlg);
      return;
    }

    if (action === 'select-agenda-date') {
      selectedAgendaDate = actionEl.dataset.date || getLocalDateIso(0);
      renderShellAndView();
      return;
    }

    if (action === 'toggle-routine-today') {
      const rid = actionEl.dataset.routineId;
      const todayIso = getLocalDateIso(0);
      commitState({
        ...state,
        routines: state.routines.map((r) => {
          if (r.id !== rid) return r;
          const exists = r.completedDates.includes(todayIso);
          return {
            ...r,
            completedDates: exists
              ? r.completedDates.filter((d) => d !== todayIso)
              : [...r.completedDates, todayIso],
            restDates: r.restDates.filter((d) => d !== todayIso)
          };
        })
      });
      renderShellAndView();
      return;
    }

    if (action === 'toggle-routine-rest') {
      const rid = actionEl.dataset.routineId;
      const todayIso = getLocalDateIso(0);
      commitState({
        ...state,
        routines: state.routines.map((r) => {
          if (r.id !== rid) return r;
          const exists = r.restDates.includes(todayIso);
          return {
            ...r,
            restDates: exists
              ? r.restDates.filter((d) => d !== todayIso)
              : [...r.restDates, todayIso],
            completedDates: r.completedDates.filter((d) => d !== todayIso)
          };
        })
      });
      showToast('Descanso registrado sin culpa.');
      renderShellAndView();
      return;
    }

    if (action === 'delete-routine') {
      const rid = actionEl.dataset.routineId;
      commitState({
        ...state,
        routines: state.routines.filter((r) => r.id !== rid)
      });
      renderShellAndView();
      return;
    }

    if (action === 'delete-category') {
      const cid = actionEl.dataset.catId;
      const fallbackId = state.categories.find((c) => c.id !== cid)?.id;
      if (!fallbackId) return;
      commitState({
        ...state,
        categories: state.categories.filter((c) => c.id !== cid),
        tasks: state.tasks.map((t) => (t.categoryId === cid ? { ...t, categoryId: fallbackId } : t)),
        routines: state.routines.map((r) => (r.categoryId === cid ? { ...r, categoryId: fallbackId } : r))
      });
      renderShellAndView();
      return;
    }

    if (action === 'sync-push') {
      settingsMeta.syncStatus = 'syncing';
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      const res = await pushSyncState(state.preferences.workspaceId, state);
      settingsMeta.syncStatus = res.status;
      settingsMeta.lastSyncMessage = res.updatedAt
        ? `Respaldado ${new Date(res.updatedAt).toLocaleTimeString('es-MX')}`
        : res.message || '';
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      showToast(res.status === 'synced' ? 'Datos guardados en la nube local.' : res.message || 'Guardado local.');
      return;
    }

    if (action === 'sync-pull') {
      const res = await pullSyncState(state.preferences.workspaceId);
      if (!res.ok) {
        showToast(res.message);
        return;
      }
      commitState(res.state, true);
      settingsMeta.syncStatus = 'synced';
      settingsMeta.lastSyncMessage = `Descargado ${new Date(res.updatedAt).toLocaleTimeString('es-MX')}`;
      const dlg = document.getElementById('settings-dialog') as HTMLDialogElement;
      if (dlg.open) dlg.innerHTML = renderSettingsDialogContent(state, settingsMeta);
      renderShellAndView();
      showToast('Datos restaurados desde el espacio en la nube.');
      return;
    }

    if (action === 'export-json') {
      const jsonText = exportBackupJson(state);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `impulsoClaro-respaldo-${getLocalDateIso(0)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Respaldo JSON descargado (sin API Key).');
      return;
    }

    if (action === 'copy-markdown') {
      const md = exportTodayMarkdown(state);
      await navigator.clipboard?.writeText(md).catch(() => {});
      showToast('Plan de hoy copiado en formato Markdown.');
      return;
    }

    if (action === 'reset-demo-data') {
      const fresh = createInitialState();
      commitState({ ...fresh, preferences: { ...fresh.preferences, theme: state.preferences.theme, tone: state.preferences.tone } });
      renderShellAndView();
      showToast('Datos de ejemplo restaurados.');
      return;
    }

    if (action === 'toast-undo') {
      const tid = actionEl.dataset.toastId;
      const found = toasts.find((t) => t.id === tid);
      if (found?.onUndo) {
        found.onUndo();
        toasts = toasts.filter((t) => t.id !== tid);
        renderToasts();
      }
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target as HTMLElement | null;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
      if (target.hasAttribute('aria-invalid')) updateFieldAriaState(target);
    }

    if (target?.dataset.action === 'edit-api-key-draft' && target instanceof HTMLInputElement) {
      settingsMeta.apiKeyDraft = target.value;
    }
    if (target?.dataset.action === 'edit-workspace-id' && target instanceof HTMLInputElement) {
      state = {
        ...state,
        preferences: { ...state.preferences, workspaceId: target.value.trim() || 'mi-espacio-claro' }
      };
      saveLocalState(state);
    }
  });

  document.addEventListener('change', async (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
      updateFieldAriaState(target, true);
    }

    const action = target.dataset.action;

    if (action === 'toggle-session-only-key' && target instanceof HTMLInputElement) {
      const sessionOnly = target.checked;
      saveGeminiApiKey(apiKey, sessionOnly);
      commitState({ ...state, gemini: { ...state.gemini, sessionOnlyKey: sessionOnly } });
      return;
    }

    if (action === 'toggle-fallback' && target instanceof HTMLInputElement) {
      commitState({ ...state, gemini: { ...state.gemini, allowFallback: target.checked } });
      return;
    }

    if (action === 'set-custom-model' && target instanceof HTMLSelectElement) {
      const taskType = target.dataset.taskType as RoutingTaskType;
      const model = target.value as GeminiModelId;
      commitState({
        ...state,
        gemini: {
          ...state.gemini,
          customModels: { ...state.gemini.customModels, [taskType]: model }
        }
      });
      return;
    }

    if (action === 'change-task-slot' && target instanceof HTMLSelectElement) {
      const id = target.dataset.taskId;
      const slot = target.value as TimeSlot;
      commitState({
        ...state,
        tasks: state.tasks.map((t) => (t.id === id ? { ...t, timeSlot: slot } : t))
      });
      renderShellAndView();
      return;
    }

    if (action === 'set-import-mode' && target instanceof HTMLInputElement) {
      settingsMeta.importMode = target.value === 'replace' ? 'replace' : 'merge';
      return;
    }

    if (action === 'import-json' && target instanceof HTMLInputElement) {
      const file = target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = parseImportedBackup(text, state, settingsMeta.importMode);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      commitState(res.state);
      renderShellAndView();
      showToast(res.summary);
      return;
    }
  });

  document.addEventListener(
    'blur',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) {
        updateFieldAriaState(target, true);
      }
    },
    true
  );

  document.addEventListener('submit', async (event) => {
    const form = event.target as HTMLFormElement | null;
    if (!form) return;

    if (form.id === 'quick-capture-form') {
      event.preventDefault();
      await handleQuickCaptureSubmit();
      return;
    }

    if (form.id === 'new-task-form') {
      event.preventDefault();
      const fd = new FormData(form);
      const title = String(fd.get('title') || '').trim();
      if (title.length < 2) return;
      const nowIso = new Date().toISOString();
      const newTask: Task = {
        id: `task-${Date.now().toString(36)}`,
        title,
        notes: String(fd.get('notes') || '').trim() || undefined,
        categoryId: String(fd.get('categoryId') || state.categories[0].id),
        scheduledDate: String(fd.get('scheduledDate') || getLocalDateIso(0)),
        timeSlot: (fd.get('timeSlot') as TimeSlot) || 'sin_hora',
        estimatedMinutes: Math.max(2, Number(fd.get('estimatedMinutes')) || 15),
        energy: (fd.get('energy') as EnergyLevel) || 'media',
        completed: false,
        rescheduleCount: 0,
        source: 'manual',
        createdAt: nowIso,
        updatedAt: nowIso,
        microSteps: []
      };
      commitState({ ...state, tasks: [newTask, ...state.tasks] });
      const dlg = document.getElementById('new-task-dialog') as HTMLDialogElement;
      await closeTopLayer(dlg);
      renderShellAndView();
      showToast('Tarea agregada.');
      return;
    }

    if (form.id === 'new-routine-form') {
      event.preventDefault();
      const fd = new FormData(form);
      const title = String(fd.get('title') || '').trim();
      if (title.length < 2) return;
      const freq = String(fd.get('frequency') || 'daily') as
        | 'daily'
        | 'weekdays'
        | 'flexible_weekly';
      commitState({
        ...state,
        routines: [
          ...state.routines,
          {
            id: `routine-${Date.now().toString(36)}`,
            title,
            categoryId: String(fd.get('categoryId') || state.categories[0].id),
            frequency: freq,
            weeklyTarget: freq === 'flexible_weekly' ? 3 : undefined,
            preferredSlot: 'mañana',
            estimatedMinutes: Math.max(1, Number(fd.get('estimatedMinutes')) || 5),
            completedDates: [],
            restDates: [],
            active: true,
            createdAt: new Date().toISOString()
          }
        ]
      });
      renderShellAndView();
      showToast('Rutina añadida.');
      return;
    }

    if (form.id === 'new-category-form') {
      event.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      if (name.length < 2) return;
      commitState({
        ...state,
        categories: [
          ...state.categories,
          {
            id: `cat-${Date.now().toString(36)}`,
            name,
            emoji: String(fd.get('emoji') || '✨').trim() || '✨',
            color: String(fd.get('color') || '#2B6758')
          }
        ]
      });
      renderShellAndView();
      showToast(`Categoría "${name}" creada.`);
      return;
    }

    if (form.id === 'mood-checkin-form') {
      event.preventDefault();
      const fd = new FormData(form);
      const mood = (fd.get('mood') as MoodType) || 'neutral';
      const energy = Number(fd.get('energy')) || 3;
      const note = String(fd.get('note') || '').trim();
      logMoodQuick(mood, energy, note);
    }
  });

  window.addEventListener('online', () => {
    todayMeta.isOnline = true;
    renderHeaderStatus();
    renderShellAndView();
  });

  window.addEventListener('offline', () => {
    todayMeta.isOnline = false;
    renderHeaderStatus();
    renderShellAndView();
    showToast('Sin conexión: captura y desglose continúan con el motor local.');
  });

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'impulsoClaro:state:v1') {
      state = loadLocalState();
      applyThemeToDocument(state.preferences.theme);
      renderShellAndView();
    }
  });
}

applyThemeToDocument(state.preferences.theme);
bindGlobalListeners();
renderShellAndView();

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !isCapacitorNative() &&
  window.location.protocol === 'https:'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
