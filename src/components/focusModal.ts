import type { Task } from '../types.js';
import { escapeHtml } from '../utils/dialogHelpers.js';

export interface FocusSessionState {
  taskId: string | null;
  stepIndex: number;
  durationSeconds: number;
  remainingSeconds: number;
  running: boolean;
  subSplitting: boolean;
}

export function renderFocusDialogContent(
  task: Task | undefined,
  focus: FocusSessionState
): string {
  if (!task) {
    return `
      <div class="dialog-header">
        <h1 id="focus-dialog-title" class="dialog-title">Modo Un Solo Paso</h1>
        <button type="button" class="btn btn-ghost btn-sm" command="close" commandfor="focus-dialog" data-action="close-focus">Cerrar</button>
      </div>
      <div class="dialog-body"><p>Selecciona una tarea para empezar.</p></div>
    `;
  }

  const pendingSteps = task.microSteps.filter((s) => !s.completed);
  const currentStep =
    pendingSteps[focus.stepIndex % Math.max(1, pendingSteps.length)] ?? null;
  const activeLabel = currentStep ? currentStep.text : task.title;
  const stepNumber = currentStep
    ? task.microSteps.findIndex((s) => s.id === currentStep.id) + 1
    : 1;

  const mins = String(Math.floor(focus.remainingSeconds / 60)).padStart(2, '0');
  const secs = String(focus.remainingSeconds % 60).padStart(2, '0');
  const ratio =
    focus.durationSeconds > 0
      ? Math.max(0, Math.min(1, focus.remainingSeconds / focus.durationSeconds))
      : 1;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return `
    <div class="dialog-header">
      <div>
        <h1 id="focus-dialog-title" class="dialog-title">Modo Sin Fricción · Un Solo Paso</h1>
        <p style="font-size:0.8rem;color:var(--ink-muted);margin-top:0.15rem;">
          Tarea: ${escapeHtml(task.title)}
        </p>
      </div>
      <button
        type="button"
        class="btn btn-ghost btn-sm"
        data-action="close-focus"
        aria-label="Cerrar Modo Un Solo Paso"
      >
        Cerrar ✕
      </button>
    </div>

    <div class="focus-stage">
      <span class="status-pill is-ok">
        ${
          currentStep
            ? `Micro-paso ${stepNumber} de ${task.microSteps.length} · ~${currentStep.estimatedMinutes} min`
            : `Paso directo · ~${task.estimatedMinutes} min`
        }
      </span>

      <div class="focus-step-card">
        ${escapeHtml(activeLabel)}
      </div>

      <div class="timer-ring-wrap" aria-label="Temporizador suave">
        <svg width="136" height="136" viewBox="0 0 136 136" aria-hidden="true">
          <circle
            cx="68"
            cy="68"
            r="${radius}"
            fill="none"
            stroke="var(--border-subtle)"
            stroke-width="8"
          />
          <circle
            cx="68"
            cy="68"
            r="${radius}"
            fill="none"
            stroke="var(--accent-primary)"
            stroke-width="8"
            stroke-linecap="round"
            stroke-dasharray="${circumference.toFixed(1)}"
            stroke-dashoffset="${dashOffset.toFixed(1)}"
            transform="rotate(-90 68 68)"
          />
        </svg>
        <div class="timer-readout" id="focus-timer-readout">${mins}:${secs}</div>
      </div>

      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.4rem;">
        ${[2, 5, 10, 15, 25]
          .map(
            (m) => `
          <button
            type="button"
            class="chip-btn"
            data-action="set-focus-minutes"
            data-minutes="${m}"
            style="${Math.round(focus.durationSeconds / 60) === m ? 'border-color:var(--accent-primary);color:var(--accent-primary);font-weight:700;' : ''}"
          >${m} min</button>
        `
          )
          .join('')}
      </div>

      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.55rem;width:100%;">
        <button
          type="button"
          class="btn btn-secondary"
          data-action="toggle-focus-timer"
        >
          ${focus.running ? '⏸ Pausar reloj' : '▶ Iniciar reloj'}
        </button>

        <button
          type="button"
          id="focus-subsplit-btn"
          class="btn btn-warm"
          data-action="focus-make-smaller"
          data-task-id="${escapeHtml(task.id)}"
          data-step-id="${escapeHtml(currentStep?.id ?? '')}"
          ${focus.subSplitting ? 'disabled' : ''}
        >
          ${focus.subSplitting ? 'Encogiendo paso...' : '✦ Hacerlo aún más pequeño'}
        </button>

        ${
          pendingSteps.length > 1
            ? `
          <button
            type="button"
            class="btn btn-ghost"
            data-action="focus-next-step"
          >
            Otro paso →
          </button>
        `
            : ''
        }
      </div>

      <button
        type="button"
        id="focus-complete-step-btn"
        class="btn btn-primary"
        style="width:100%;padding:0.8rem 1rem;font-size:0.95rem;"
        data-action="focus-complete-step"
        data-task-id="${escapeHtml(task.id)}"
        data-step-id="${escapeHtml(currentStep?.id ?? '')}"
      >
        ✓ ¡Listo, paso completado!
      </button>
    </div>
  `;
}
