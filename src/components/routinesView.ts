import { getLocalDateIso } from '../data/defaults.js';
import type { AppState, Routine } from '../types.js';
import { escapeHtml, formatShortDayEs } from '../utils/dialogHelpers.js';

function frequencyLabel(routine: Routine): string {
  switch (routine.frequency) {
    case 'daily':
      return 'Diaria flexible';
    case 'weekdays':
      return 'Lunes a viernes';
    case 'flexible_weekly':
      return `${routine.weeklyTarget ?? 3} veces/semana`;
    case 'specific_days':
      return 'Días elegidos';
  }
}

const SWATCH_COLORS = ['#2B6758', '#C26946', '#3F6A8A', '#587E52', '#B07B2C', '#7D5C43'];

export function renderRoutinesView(state: AppState): string {
  const todayIso = getLocalDateIso(0);
  const last7 = Array.from({ length: 7 }, (_, i) => getLocalDateIso(i - 6));
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Rutinas flexibles y categorías</h1>
        <p class="page-subtitle">
          Sin efecto "todo o nada": retomar hoy o marcar un día de descanso también cuida tu constancia.
        </p>
      </div>
    </section>

    <section class="task-list" aria-label="Lista de rutinas">
      ${state.routines
        .map((r) => {
          const cat = catMap.get(r.categoryId);
          const doneToday = r.completedDates.includes(todayIso);
          const restToday = r.restDates.includes(todayIso);
          const weeklyCount = last7.filter((d) => r.completedDates.includes(d)).length;

          return `
            <article class="surface-card">
              <div style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:0.75rem;">
                <div style="flex:1;min-width:220px;">
                  <div style="font-weight:700;font-size:0.98rem;">${escapeHtml(r.title)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.35rem;align-items:center;">
                    ${
                      cat
                        ? `<span class="cat-badge"><span class="cat-dot" style="background:${escapeHtml(cat.color)}"></span>${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)}</span>`
                        : ''
                    }
                    <span class="meta-mono">${frequencyLabel(r)}</span>
                    <span class="meta-mono">· ~${r.estimatedMinutes} min</span>
                    <span class="meta-mono">· ${weeklyCount}/7 esta semana</span>
                  </div>
                </div>

                <div class="routine-dots" aria-label="Últimos 7 días">
                  ${last7
                    .map((d) => {
                      const { weekday } = formatShortDayEs(d);
                      const isDone = r.completedDates.includes(d);
                      const isRest = r.restDates.includes(d);
                      return `
                        <span
                          class="routine-dot ${isDone ? 'is-done' : isRest ? 'is-rest' : ''}"
                          title="${d}: ${isDone ? 'Hecha' : isRest ? 'Descanso consciente' : 'Sin registro'}"
                        >${isDone ? '✓' : isRest ? '·' : weekday.slice(0, 1)}</span>
                      `;
                    })
                    .join('')}
                </div>
              </div>

              <div class="task-actions">
                <button
                  type="button"
                  class="btn ${doneToday ? 'btn-primary' : 'btn-secondary'} btn-sm"
                  data-action="toggle-routine-today"
                  data-routine-id="${escapeHtml(r.id)}"
                >
                  ${doneToday ? '✓ Hecha hoy' : 'Marcar hecha hoy'}
                </button>
                <button
                  type="button"
                  class="btn ${restToday ? 'btn-warm' : 'btn-ghost'} btn-sm"
                  data-action="toggle-routine-rest"
                  data-routine-id="${escapeHtml(r.id)}"
                >
                  ${restToday ? '☁️ Día de descanso activo' : 'Descanso sin culpa hoy'}
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  data-action="delete-routine"
                  data-routine-id="${escapeHtml(r.id)}"
                >
                  Quitar
                </button>
              </div>
            </article>
          `;
        })
        .join('')}
    </section>

    <section class="surface-card" aria-labelledby="new-routine-heading">
      <h2 id="new-routine-heading" class="section-heading" style="margin-bottom:0.85rem;">Crear nueva rutina amable</h2>
      <form id="new-routine-form" class="grid-2">
        <div class="field-group">
          <label for="routine-title-input" class="field-label">Nombre de la rutina</label>
          <input
            id="routine-title-input"
            name="title"
            class="text-input"
            required
            minlength="2"
            placeholder="Ej: Tomar medicación y agua al despertar"
            data-error="routine-title-err"
          />
          <div id="routine-title-err" class="error-msg">Escribe al menos 2 caracteres para la rutina.</div>
        </div>

        <div class="field-group">
          <label for="routine-category-select" class="field-label">Categoría</label>
          <select id="routine-category-select" name="categoryId" class="select-input">
            ${state.categories
              .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.emoji)} ${escapeHtml(c.name)}</option>`)
              .join('')}
          </select>
        </div>

        <div class="field-group">
          <label for="routine-freq-select" class="field-label">Frecuencia flexible</label>
          <select id="routine-freq-select" name="frequency" class="select-input">
            <option value="daily">Diaria flexible</option>
            <option value="weekdays">Lunes a viernes</option>
            <option value="flexible_weekly">3 veces por semana (sin día fijo)</option>
          </select>
        </div>

        <div class="field-group">
          <label for="routine-minutes-input" class="field-label">Duración corta (min)</label>
          <input id="routine-minutes-input" name="estimatedMinutes" type="number" min="1" max="60" value="5" class="text-input" />
        </div>

        <div style="grid-column: 1 / -1; display:flex; justify-content:flex-end;">
          <button type="submit" class="btn btn-primary btn-sm">+ Añadir rutina</button>
        </div>
      </form>
    </section>

    <section class="surface-card" aria-labelledby="categories-heading">
      <h2 id="categories-heading" class="section-heading" style="margin-bottom:0.75rem;">Tus categorías personalizadas</h2>
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem;">
        ${state.categories
          .map(
            (c) => `
          <span class="status-pill" style="padding:0.35rem 0.7rem;">
            <span class="cat-dot" style="background:${escapeHtml(c.color)}"></span>
            <span>${escapeHtml(c.emoji)} ${escapeHtml(c.name)}</span>
            ${
              state.categories.length > 1
                ? `<button type="button" aria-label="Eliminar categoría ${escapeHtml(c.name)}" data-action="delete-category" data-cat-id="${escapeHtml(c.id)}" style="margin-left:0.25rem;color:var(--ink-muted);">✕</button>`
                : ''
            }
          </span>
        `
          )
          .join('')}
      </div>

      <form id="new-category-form" style="display:flex;flex-wrap:wrap;gap:0.55rem;align-items:flex-end;">
        <div class="field-group" style="flex:1;min-width:170px;">
          <label for="cat-name-input" class="field-label">Nueva categoría</label>
          <input
            id="cat-name-input"
            name="name"
            class="text-input"
            required
            minlength="2"
            placeholder="Ej: Creatividad, Finanzas..."
            data-error="cat-name-err"
          />
          <div id="cat-name-err" class="error-msg">Ingresa un nombre de al menos 2 letras.</div>
        </div>
        <div class="field-group" style="width:90px;">
          <label for="cat-emoji-input" class="field-label">Ícono</label>
          <input id="cat-emoji-input" name="emoji" class="text-input" value="✨" maxlength="4" />
        </div>
        <div class="field-group" style="width:130px;">
          <label for="cat-color-select" class="field-label">Color suave</label>
          <select id="cat-color-select" name="color" class="select-input">
            ${SWATCH_COLORS.map((hex, i) => `<option value="${hex}">Tono ${i + 1}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-secondary">+ Crear categoría</button>
      </form>
    </section>
  `;
}
