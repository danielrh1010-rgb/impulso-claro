import { getLocalDateIso } from '../data/defaults.js';
import type { AppState } from '../types.js';
import { escapeHtml } from '../utils/dialogHelpers.js';

export function renderNewTaskDialogContent(state: AppState, defaultDate = getLocalDateIso(0)): string {
  return `
    <div class="dialog-header">
      <h1 id="new-task-dialog-title" class="dialog-title">Nueva tarea manual</h1>
      <button type="button" class="btn btn-ghost btn-sm" data-action="close-new-task">Cerrar ✕</button>
    </div>

    <form id="new-task-form">
      <div class="dialog-body">
        <div class="field-group">
          <label for="new-task-title" class="field-label">¿Qué quieres hacer?</label>
          <input
            id="new-task-title"
            name="title"
            class="text-input"
            required
            minlength="2"
            autofocus
            placeholder="Ej: Enviar comprobante de inscripción"
            data-error="new-task-title-err"
          />
          <div id="new-task-title-err" class="error-msg">Escribe al menos 2 caracteres.</div>
        </div>

        <div class="field-group">
          <label for="new-task-notes" class="field-label">Nota breve (opcional)</label>
          <input id="new-task-notes" name="notes" class="text-input" placeholder="Cualquier detalle para quitarte carga mental" />
        </div>

        <div class="grid-2">
          <div class="field-group">
            <label for="new-task-cat" class="field-label">Categoría</label>
            <select id="new-task-cat" name="categoryId" class="select-input">
              ${state.categories
                .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.emoji)} ${escapeHtml(c.name)}</option>`)
                .join('')}
            </select>
          </div>

          <div class="field-group">
            <label for="new-task-date" class="field-label">Día</label>
            <input id="new-task-date" name="scheduledDate" type="date" class="text-input" value="${escapeHtml(defaultDate)}" required />
          </div>

          <div class="field-group">
            <label for="new-task-slot" class="field-label">Momento</label>
            <select id="new-task-slot" name="timeSlot" class="select-input">
              <option value="mañana">🌅 Mañana</option>
              <option value="tarde">☀️ Tarde</option>
              <option value="noche">🌙 Noche</option>
              <option value="sin_hora">🍃 Flexible / Sin hora</option>
            </select>
          </div>

          <div class="field-group">
            <label for="new-task-mins" class="field-label">Tiempo estimado (min)</label>
            <input id="new-task-mins" name="estimatedMinutes" type="number" min="2" max="120" value="15" class="text-input" />
          </div>
        </div>

        <div class="field-group">
          <label for="new-task-energy" class="field-label">Energía requerida</label>
          <select id="new-task-energy" name="energy" class="select-input">
            <option value="suave">🍃 Suave (fácil de empezar)</option>
            <option value="media" selected>🌿 Media</option>
            <option value="alta">⚡ Alta (conviene dividir en micro-pasos)</option>
          </select>
        </div>
      </div>

      <div class="dialog-footer">
        <button type="button" class="btn btn-secondary" data-action="close-new-task">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar tarea</button>
      </div>
    </form>
  `;
}
