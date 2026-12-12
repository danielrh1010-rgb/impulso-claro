import { getLocalDateIso } from '../data/defaults.js';
import type { AppState, Task, TimeSlot } from '../types.js';
import { escapeHtml, formatDateEs, formatShortDayEs } from '../utils/dialogHelpers.js';

const SLOT_ORDER: Array<{ key: TimeSlot; label: string; emoji: string }> = [
  { key: 'mañana', label: 'Mañana', emoji: '🌅' },
  { key: 'tarde', label: 'Tarde', emoji: '☀️' },
  { key: 'noche', label: 'Noche', emoji: '🌙' },
  { key: 'sin_hora', label: 'Flexible / Sin hora fija', emoji: '🍃' }
];

export function renderAgendaView(state: AppState, selectedDate: string): string {
  const days = Array.from({ length: 7 }, (_, i) => getLocalDateIso(i));
  const dayTasks = state.tasks.filter((t) => t.scheduledDate === selectedDate && !t.released);
  const totalMinutes = dayTasks
    .filter((t) => !t.completed)
    .reduce((acc, t) => acc + t.estimatedMinutes, 0);
  const calmBudget = 240; // 4 horas suaves recomendadas
  const loadPct = Math.min(100, Math.round((totalMinutes / calmBudget) * 100));

  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  const renderSlotTask = (t: Task) => {
    const cat = catMap.get(t.categoryId);
    return `
      <div class="model-row" style="${t.completed ? 'opacity:0.6;' : ''}">
        <div style="display:flex;align-items:center;gap:0.6rem;min-width:0;flex:1;">
          <button
            type="button"
            class="check-btn"
            role="checkbox"
            aria-checked="${t.completed ? 'true' : 'false'}"
            aria-label="Completar ${escapeHtml(t.title)}"
            data-action="toggle-task"
            data-task-id="${escapeHtml(t.id)}"
          >${t.completed ? '✓' : ''}</button>
          <div style="min-width:0;">
            <div style="font-weight:600;font-size:0.9rem;${t.completed ? 'text-decoration:line-through;' : ''}">${escapeHtml(t.title)}</div>
            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.2rem;">
              ${cat ? `<span class="meta-mono">${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)}</span>` : ''}
              <span class="meta-mono">~${t.estimatedMinutes} min</span>
              ${t.scheduledTime ? `<span class="meta-mono">· ${escapeHtml(t.scheduledTime)}</span>` : ''}
            </div>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">
          <select
            class="select-input"
            style="width:auto;padding:0.25rem 0.5rem;font-size:0.78rem;"
            aria-label="Cambiar bloque horario de ${escapeHtml(t.title)}"
            data-action="change-task-slot"
            data-task-id="${escapeHtml(t.id)}"
          >
            ${SLOT_ORDER.map(
              (s) =>
                `<option value="${s.key}" ${t.timeSlot === s.key ? 'selected' : ''}>${s.label}</option>`
            ).join('')}
          </select>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="move-task-next-day"
            data-task-id="${escapeHtml(t.id)}"
            title="Mover sin culpa al día siguiente"
          >
            +1 día
          </button>
        </div>
      </div>
    `;
  };

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Agenda y bloques suaves</h1>
        <p class="page-subtitle">${escapeHtml(formatDateEs(selectedDate))}</p>
      </div>
      <div class="topbar-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="replan-day">
          ✦ Reorganizar con IA
        </button>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-new-task">
          + Añadir tarea
        </button>
      </div>
    </section>

    <div class="day-strip" role="group" aria-label="Días próximos">
      ${days
        .map((iso, idx) => {
          const { weekday, dayNum } = formatShortDayEs(iso);
          const count = state.tasks.filter(
            (t) => t.scheduledDate === iso && !t.completed && !t.released
          ).length;
          return `
            <button
              type="button"
              class="day-pill"
              aria-pressed="${iso === selectedDate ? 'true' : 'false'}"
              data-action="select-agenda-date"
              data-date="${iso}"
            >
              <span style="font-size:0.74rem;opacity:0.85;">${idx === 0 ? 'Hoy' : weekday}</span>
              <span style="font-size:1.15rem;font-weight:700;">${dayNum}</span>
              <span class="meta-mono" style="color:inherit;opacity:0.8;">${count} tar.</span>
            </button>
          `;
        })
        .join('')}
    </div>

    <section class="surface-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.5rem;">
        <span style="font-weight:600;font-size:0.9rem;">Carga estimada del día</span>
        <span class="meta-mono">${totalMinutes} min de ${calmBudget} min recomendados</span>
      </div>
      <div class="progress-bar-track" aria-hidden="true">
        <div
          class="progress-bar-fill"
          style="width:${loadPct}%;background-color:${totalMinutes > calmBudget ? 'var(--accent-warm)' : 'var(--accent-primary)'};"
        ></div>
      </div>
      <p style="font-size:0.8rem;color:var(--ink-muted);margin-top:0.45rem;">
        ${
          totalMinutes > calmBudget
            ? 'Día cargado: considera mover 1 o 2 elementos al día siguiente sin culpa.'
            : 'Carga amable y realista para proteger tu descanso.'
        }
      </p>
    </section>

    <div class="task-list">
      ${SLOT_ORDER.map((slot) => {
        const items = dayTasks.filter((t) => t.timeSlot === slot.key);
        return `
          <section class="surface-card">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.65rem;">
              <h2 class="section-heading">${slot.emoji} ${slot.label}</h2>
              <span class="meta-mono">${items.length}</span>
            </div>
            ${
              items.length === 0
                ? `<p style="font-size:0.84rem;color:var(--ink-muted);">Sin tareas en este bloque.</p>`
                : `<div class="model-table">${items.map(renderSlotTask).join('')}</div>`
            }
          </section>
        `;
      }).join('')}
    </div>
  `;
}
