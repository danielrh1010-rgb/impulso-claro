import { getLocalDateIso, MOOD_META, TONE_LABELS } from '../data/defaults.js';
import { selectModelForTask } from '../services/geminiRouter.js';
import { isAudioClipSupported, isSpeechDictationSupported } from '../services/voice.js';
import type { AppState, MoodType, Task } from '../types.js';
import { escapeHtml } from '../utils/dialogHelpers.js';

export interface TodayViewMeta {
  captureDraft: string;
  captureBusy: boolean;
  isDictating: boolean;
  isRecordingAudio: boolean;
  expandedTaskIds: Set<string>;
  breakingDownTaskIds: Set<string>;
  lastCoachNote: string;
  lastRouteBadge: string;
  isOnline: boolean;
  hasApiKey: boolean;
}

function renderTaskCard(task: Task, state: AppState, meta: TodayViewMeta): string {
  const cat = state.categories.find((c) => c.id === task.categoryId);
  const completedSteps = task.microSteps.filter((s) => s.completed).length;
  const totalSteps = task.microSteps.length;
  const isExpanded = meta.expandedTaskIds.has(task.id) || totalSteps > 0;
  const isBreaking = meta.breakingDownTaskIds.has(task.id);
  const energyLabel =
    task.energy === 'suave' ? 'Energía suave' : task.energy === 'alta' ? 'Energía alta' : 'Energía media';

  return `
    <article class="task-card ${task.completed ? 'is-completed' : ''}" data-task-id="${escapeHtml(task.id)}">
      <div class="task-main-row">
        <button
          type="button"
          class="check-btn"
          role="checkbox"
          aria-checked="${task.completed ? 'true' : 'false'}"
          aria-label="${task.completed ? 'Marcar como pendiente' : 'Completar tarea'}: ${escapeHtml(task.title)}"
          data-action="toggle-task"
          data-task-id="${escapeHtml(task.id)}"
        >
          ${task.completed ? '✓' : ''}
        </button>

        <div class="task-body">
          <div class="task-title">${escapeHtml(task.title)}</div>
          ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ''}

          <div class="task-meta">
            ${
              cat
                ? `<span class="cat-badge"><span class="cat-dot" style="background:${escapeHtml(cat.color)}"></span>${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)}</span>`
                : ''
            }
            <span class="meta-mono">~${task.estimatedMinutes} min</span>
            ${task.scheduledTime ? `<span class="meta-mono">· ${escapeHtml(task.scheduledTime)}</span>` : ''}
            <span class="meta-mono">· ${energyLabel}</span>
            ${
              totalSteps > 0
                ? `<span class="meta-mono">· ${completedSteps}/${totalSteps} pasos</span>`
                : ''
            }
          </div>

          ${
            totalSteps > 0 && isExpanded
              ? `
            <div class="micro-steps-box" aria-label="Micro-pasos de ${escapeHtml(task.title)}">
              ${task.microSteps
                .map(
                  (step, idx) => `
                <div class="micro-step-row ${step.completed ? 'is-done' : ''}">
                  <button
                    type="button"
                    class="check-btn"
                    style="width:20px;height:20px;font-size:0.75rem"
                    role="checkbox"
                    aria-checked="${step.completed ? 'true' : 'false'}"
                    aria-label="Completar paso ${idx + 1}: ${escapeHtml(step.text)}"
                    data-action="toggle-microstep"
                    data-task-id="${escapeHtml(task.id)}"
                    data-step-id="${escapeHtml(step.id)}"
                  >${step.completed ? '✓' : ''}</button>
                  <span style="flex:1">${escapeHtml(step.text)}</span>
                  <span class="meta-mono">${step.estimatedMinutes}m</span>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }

          ${
            !task.completed
              ? `
            <div class="task-actions">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                data-action="open-focus"
                data-task-id="${escapeHtml(task.id)}"
              >
                ▶ Modo Un Solo Paso
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-action="breakdown-task"
                data-task-id="${escapeHtml(task.id)}"
                ${isBreaking ? 'disabled' : ''}
              >
                ${isBreaking ? 'Dividiendo...' : totalSteps > 0 ? '↻ Regenerar pasos' : '✦ Dividir en micro-pasos'}
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                data-action="reschedule-tomorrow"
                data-task-id="${escapeHtml(task.id)}"
                title="Mover sin culpa a mañana"
              >
                Pasar a mañana
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                data-action="delete-task"
                data-task-id="${escapeHtml(task.id)}"
              >
                Soltar
              </button>
            </div>
          `
              : ''
          }
        </div>
      </div>
    </article>
  `;
}

export function renderTodayView(state: AppState, meta: TodayViewMeta): string {
  const todayIso = getLocalDateIso(0);
  const todayTasks = state.tasks.filter((t) => t.scheduledDate === todayIso && !t.released);
  const overdueTasks = state.tasks.filter(
    (t) => t.scheduledDate < todayIso && !t.completed && !t.released
  );

  const pendingToday = todayTasks.filter((t) => !t.completed);
  const completedToday = todayTasks.filter((t) => t.completed);

  const visiblePending = state.preferences.lightViewMode
    ? pendingToday.slice(0, 3)
    : pendingToday;
  const hiddenCount = pendingToday.length - visiblePending.length;

  const todayMood = state.moods.find((m) => m.date === todayIso);
  const todayFortune = state.fortunes.find((f) => f.date === todayIso);

  const predictedRoute = selectModelForTask('quick_capture', state.gemini, meta.captureDraft);
  const toneInfo = TONE_LABELS[state.preferences.tone];
  const speechOk = isSpeechDictationSupported();
  const audioOk = isAudioClipSupported();

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Hoy, paso a paso</h1>
        <p class="page-subtitle">
          Asistente en tono <strong>${escapeHtml(toneInfo.name)}</strong> ·
          ${
            meta.hasApiKey
              ? `Enrutamiento Gemini activo (<span class="meta-mono">${escapeHtml(predictedRoute.model)}</span>)`
              : 'Motor local inteligente activo'
          }
        </p>
      </div>
      <div class="topbar-actions">
        <button
          type="button"
          id="toggle-light-view-btn"
          class="btn ${state.preferences.lightViewMode ? 'btn-primary' : 'btn-secondary'} btn-sm"
          aria-pressed="${state.preferences.lightViewMode ? 'true' : 'false'}"
          data-action="toggle-light-view"
        >
          ${state.preferences.lightViewMode ? '✦ Vista Ligera activa (Top 3)' : 'Vista Ligera (Top 3)'}
        </button>
        <button
          type="button"
          id="open-new-task-btn"
          class="btn btn-secondary btn-sm"
          data-action="open-new-task"
        >
          + Tarea manual
        </button>
      </div>
    </section>

    <!-- Captura rápida & voz a plan -->
    <section class="capture-card" aria-labelledby="capture-heading">
      <div class="capture-header">
        <label id="capture-heading" for="quick-capture-input" class="capture-label">
          <span>✦ Vacía tu mente (texto o voz)</span>
        </label>
        <span class="meta-mono" id="capture-route-hint">
          ${
            !meta.isOnline
              ? 'Sin conexión -> Motor local'
              : meta.hasApiKey
                ? `Ruta prevista: ${escapeHtml(predictedRoute.model)}`
                : 'Sin API Key -> Motor local'
          }
        </span>
      </div>

      <form id="quick-capture-form">
        <textarea
          id="quick-capture-input"
          class="capture-textarea"
          placeholder="Ej: Mañana a las 10 pagar internet y estudiar 20 min física por la tarde; también me agobia el informe de ventas..."
          aria-describedby="capture-route-hint"
        >${escapeHtml(meta.captureDraft)}</textarea>

        <div class="capture-toolbar">
          <div class="capture-tools-left">
            <button
              type="button"
              id="voice-dictate-btn"
              class="btn btn-secondary btn-sm ${meta.isDictating ? 'is-recording' : ''}"
              data-action="toggle-dictation"
              title="${speechOk ? 'Dictar con voz en español' : 'Dictado Web Speech no disponible en este navegador'}"
            >
              ${meta.isDictating ? '● Detener dictado' : '🎙️ Dictar voz'}
            </button>
            ${
              audioOk
                ? `
              <button
                type="button"
                id="voice-audio-gemini-btn"
                class="btn btn-secondary btn-sm ${meta.isRecordingAudio ? 'is-recording' : ''}"
                data-action="toggle-audio-clip"
                ${!meta.hasApiKey || !meta.isOnline ? 'title="Graba nota de voz y envía a Gemini 4 Hydrogen (requiere conexión y API Key)"' : ''}
              >
                ${meta.isRecordingAudio ? '■ Enviar audio a Gemini' : '🎧 Nota de audio IA'}
              </button>
            `
                : ''
            }
          </div>

          <div class="capture-tools-right">
            <button
              type="submit"
              id="quick-capture-submit"
              class="btn btn-primary"
              ${meta.captureBusy ? 'disabled' : ''}
            >
              ${meta.captureBusy ? 'Organizando...' : 'Convertir en plan →'}
            </button>
          </div>
        </div>
      </form>

      ${
        meta.lastCoachNote
          ? `
        <div class="surface-soft" style="margin-top:0.8rem;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;">
          <span style="font-size:0.85rem;">${escapeHtml(meta.lastCoachNote)}</span>
          ${meta.lastRouteBadge ? `<span class="status-pill">${escapeHtml(meta.lastRouteBadge)}</span>` : ''}
        </div>
      `
          : ''
      }

      <div class="capture-examples" aria-label="Ejemplos rápidos">
        <button type="button" class="chip-btn" data-action="fill-example" data-text="Mañana a las 10 pagar internet y estudiar 20 min física por la tarde">
          Ejemplo: Mañana 10h pagar internet y estudiar física
        </button>
        <button type="button" class="chip-btn" data-action="fill-example" data-text="Hoy me bloquea ordenar la casa, también responder correos y comprar fruta en la noche">
          Ejemplo: Desbloqueo + tareas mixtas
        </button>
      </div>
    </section>

    <!-- Bandeja compasiva de pendientes atrasados -->
    ${
      overdueTasks.length > 0
        ? `
      <details class="overdue-tray" open>
        <summary class="overdue-summary">
          <span>🌤️ Pendientes de retomar sin culpa (${overdueTasks.length})</span>
          <span style="font-size:0.8rem;font-weight:500;">El ritmo real importa más que no fallar</span>
        </summary>
        <div class="overdue-list">
          ${overdueTasks
            .map(
              (t) => `
            <div class="overdue-item">
              <div style="min-width:0;flex:1">
                <div style="font-weight:600;font-size:0.9rem;">${escapeHtml(t.title)}</div>
                <div class="meta-mono">Venía de ${escapeHtml(t.scheduledDate)} · ~${t.estimatedMinutes} min</div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
                <button type="button" class="btn btn-primary btn-sm" data-action="bring-today" data-task-id="${escapeHtml(t.id)}">Traer a hoy</button>
                <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule-tomorrow" data-task-id="${escapeHtml(t.id)}">Mañana</button>
                <button type="button" class="btn btn-ghost btn-sm" data-action="release-task" data-task-id="${escapeHtml(t.id)}">Soltar</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </details>
    `
        : ''
    }

    <!-- Acompañamiento emocional + Galleta de la fortuna -->
    <section class="companion-grid" aria-label="Bienestar del día">
      <div class="surface-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
          <h2 class="section-heading">¿Cómo llegas hoy?</h2>
          ${
            todayMood
              ? `<span class="status-pill is-ok">${MOOD_META[todayMood.mood].emoji} ${MOOD_META[todayMood.mood].label}</span>`
              : `<span class="meta-mono">Check-in rápido</span>`
          }
        </div>
        <div class="mood-pills" role="group" aria-label="Selector rápido de estado de ánimo">
          ${(Object.keys(MOOD_META) as MoodType[])
            .map((key) => {
              const info = MOOD_META[key];
              const active = todayMood?.mood === key;
              return `
                <button
                  type="button"
                  class="mood-pill"
                  aria-pressed="${active ? 'true' : 'false'}"
                  data-action="quick-mood"
                  data-mood="${key}"
                >
                  <span>${info.emoji}</span>
                  <span>${info.label}</span>
                </button>
              `;
            })
            .join('')}
        </div>
        <p style="font-size:0.83rem;color:var(--ink-secondary);margin-top:0.65rem;">
          ${
            todayMood
              ? escapeHtml(MOOD_META[todayMood.mood].hint)
              : 'Registrar cómo estás ajusta el tono del asistente y la carga sugerida.'
          }
        </p>
      </div>

      <div class="surface-card fortune-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
          <h2 class="section-heading">Galleta de la fortuna</h2>
          <span class="meta-mono">${todayFortune?.cracked ? 'Abierta hoy' : 'Lista'}</span>
        </div>

        <div class="fortune-cookie-stage">
          <svg
            class="cookie-svg ${todayFortune?.cracked ? 'cookie-cracked' : ''}"
            viewBox="0 0 80 64"
            aria-hidden="true"
          >
            <g class="cookie-half-left">
              <path d="M40 16 C22 14, 10 28, 16 46 C22 52, 34 46, 39 32 Z" fill="#D9A05B" stroke="#9D6A2F" stroke-width="2" />
            </g>
            <g class="cookie-half-right">
              <path d="M40 16 C58 14, 70 28, 64 46 C58 52, 46 46, 41 32 Z" fill="#E3AD6A" stroke="#9D6A2F" stroke-width="2" />
            </g>
          </svg>
          <div style="flex:1;min-width:0;">
            ${
              todayFortune?.cracked
                ? `
              <div class="fortune-slip">
                <p class="fortune-quote">“${escapeHtml(todayFortune.message)}”</p>
              </div>
            `
                : `
              <p style="font-size:0.86rem;color:var(--ink-secondary);">
                Toca para abrir tu chispazo de claridad del día en tono ${escapeHtml(toneInfo.name.toLowerCase())}.
              </p>
            `
            }
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
          <button
            type="button"
            id="crack-fortune-btn"
            class="btn ${todayFortune?.cracked ? 'btn-secondary' : 'btn-warm'} btn-sm"
            data-action="crack-fortune"
          >
            ${todayFortune?.cracked ? '↻ Pedir otro chispazo' : '🥠 Abrir galleta de hoy'}
          </button>
          ${
            todayFortune?.cracked
              ? `<span style="font-size:0.78rem;color:var(--ink-muted);">Reto 1 min: ${escapeHtml(todayFortune.challenge)}</span>`
              : ''
          }
        </div>
      </div>
    </section>

    <!-- Lista principal de tareas de hoy -->
    <section aria-labelledby="today-tasks-heading">
      <div class="section-toolbar" style="margin-bottom:0.75rem;">
        <div>
          <h2 id="today-tasks-heading" class="section-heading">
            Enfoque de hoy (${pendingToday.length} pendientes · ${completedToday.length} listas)
          </h2>
          ${
            hiddenCount > 0
              ? `<p style="font-size:0.82rem;color:var(--ink-muted);">Vista Ligera oculta ${hiddenCount} tareas secundarias para evitar saturación.</p>`
              : ''
          }
        </div>
        ${
          pendingToday.length > 1
            ? `
          <button type="button" class="btn btn-secondary btn-sm" data-action="replan-day">
            ✦ Reorganizar según energía
          </button>
        `
            : ''
        }
      </div>

      ${
        visiblePending.length === 0 && completedToday.length === 0
          ? `
        <div class="surface-soft" style="text-align:center;padding:2rem 1rem;">
          <p style="font-weight:600;">Tu bandeja de hoy está despejada.</p>
          <p style="font-size:0.875rem;color:var(--ink-secondary);margin-top:0.25rem;">
            Escribe una idea arriba o añade una tarea manual cuando quieras empezar.
          </p>
        </div>
      `
          : `
        <div class="task-list">
          ${visiblePending.map((t) => renderTaskCard(t, state, meta)).join('')}
        </div>
      `
      }

      ${
        completedToday.length > 0
          ? `
        <details style="margin-top:1rem;">
          <summary style="cursor:pointer;font-size:0.875rem;font-weight:600;color:var(--ink-secondary);">
            Completadas hoy (${completedToday.length})
          </summary>
          <div class="task-list" style="margin-top:0.65rem;">
            ${completedToday.map((t) => renderTaskCard(t, state, meta)).join('')}
          </div>
        </details>
      `
          : ''
      }
    </section>
  `;
}
