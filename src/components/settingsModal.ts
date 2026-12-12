import { TONE_LABELS } from '../data/defaults.js';
import { GEMINI_MODELS, TASK_TYPE_LABELS } from '../services/geminiRouter.js';
import type {
  AiTone,
  AppState,
  GeminiConnectionStatus,
  RoutingMode,
  RoutingTaskType,
  SyncStatus,
  ThemeMode
} from '../types.js';
import { escapeHtml } from '../utils/dialogHelpers.js';

export type SettingsTab = 'gemini' | 'tone' | 'appearance' | 'data';

export interface SettingsViewMeta {
  activeTab: SettingsTab;
  apiKeyDraft: string;
  showApiKey: boolean;
  testingConnection: boolean;
  syncStatus: SyncStatus;
  lastSyncMessage: string;
  importMode: 'merge' | 'replace';
}

function connectionBadge(status: GeminiConnectionStatus): { cls: string; text: string } {
  switch (status) {
    case 'connected':
      return { cls: 'is-ok', text: 'Conectada' };
    case 'testing':
      return { cls: 'is-warn', text: 'Probando...' };
    case 'invalid_key':
      return { cls: 'is-error', text: 'Clave inválida' };
    case 'quota_exceeded':
      return { cls: 'is-warn', text: 'Sin cuota / límite' };
    case 'network_error':
      return { cls: 'is-error', text: 'Error de red' };
    case 'unconfigured':
    default:
      return { cls: '', text: 'Sin configurar' };
  }
}

export function renderSettingsDialogContent(state: AppState, meta: SettingsViewMeta): string {
  const badge = connectionBadge(
    meta.testingConnection ? 'testing' : state.gemini.lastTestStatus
  );

  return `
    <div class="dialog-header">
      <h1 id="settings-dialog-title" class="dialog-title">Ajustes, Gemini API y Enrutamiento</h1>
      <button type="button" class="btn btn-ghost btn-sm" data-action="close-settings">Cerrar ✕</button>
    </div>

    <div class="tabs-row" role="tablist" aria-label="Secciones de ajustes">
      ${(
        [
          ['gemini', '⚡ Gemini API y Ruta'],
          ['tone', '💬 Tono de IA'],
          ['appearance', '🎨 Apariencia'],
          ['data', '💾 Datos y Respaldo']
        ] as Array<[SettingsTab, string]>
      )
        .map(
          ([key, label]) => `
        <button
          type="button"
          role="tab"
          id="tab-${key}"
          class="tab-btn"
          aria-selected="${meta.activeTab === key ? 'true' : 'false'}"
          data-action="switch-settings-tab"
          data-tab="${key}"
        >${label}</button>
      `
        )
        .join('')}
    </div>

    <div class="dialog-body">
      ${
        meta.activeTab === 'gemini'
          ? `
        <!-- 1. Configuración y verificación de API Key -->
        <section class="surface-soft" aria-labelledby="api-key-heading">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.65rem;">
            <h2 id="api-key-heading" class="section-heading">Conexión con Google AI Studio (Gemini API)</h2>
            <span id="gemini-conn-status-badge" class="status-pill ${badge.cls}">
              <span class="status-dot"></span>
              <span>${badge.text}</span>
            </span>
          </div>

          <div class="security-banner" style="margin-bottom:0.85rem;">
            <span aria-hidden="true">🔒</span>
            <div>
              <strong>Seguridad de tu clave:</strong> Tu API Key se guarda únicamente en este navegador (nunca se incluye en exportaciones JSON ni sincronización) y se recomienda nunca exponerla en repositorios públicos.
            </div>
          </div>

          <div class="field-group">
            <label for="gemini-api-key-input" class="field-label">Gemini API Key</label>
            <div class="input-with-btn">
              <input
                id="gemini-api-key-input"
                type="${meta.showApiKey ? 'text' : 'password'}"
                class="text-input"
                autocomplete="off"
                spellcheck="false"
                placeholder="AIza..."
                value="${escapeHtml(meta.apiKeyDraft)}"
                data-action="edit-api-key-draft"
              />
              <button
                type="button"
                id="toggle-show-key-btn"
                class="btn btn-secondary btn-sm"
                data-action="toggle-show-api-key"
                aria-pressed="${meta.showApiKey ? 'true' : 'false'}"
              >
                ${meta.showApiKey ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>

          <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.84rem;margin-top:0.6rem;cursor:pointer;">
            <input
              type="checkbox"
              id="session-only-key-check"
              ${state.gemini.sessionOnlyKey ? 'checked' : ''}
              data-action="toggle-session-only-key"
            />
            <span>Guardar solo en esta sesión (se borra al cerrar la pestaña)</span>
          </label>

          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.85rem;">
            <button type="button" id="save-api-key-btn" class="btn btn-secondary btn-sm" data-action="save-api-key">
              Guardar clave
            </button>
            <button
              type="button"
              id="test-gemini-btn"
              class="btn btn-primary btn-sm"
              data-action="test-gemini-connection"
              ${meta.testingConnection ? 'disabled' : ''}
            >
              ${meta.testingConnection ? 'Probando conexión...' : 'Probar conexión'}
            </button>
            <button type="button" id="clear-api-key-btn" class="btn btn-ghost btn-sm" data-action="clear-api-key">
              Limpiar clave
            </button>
          </div>

          ${
            state.gemini.lastTestMessage
              ? `
            <div
              id="gemini-test-feedback"
              class="surface-card"
              style="margin-top:0.75rem;padding:0.65rem 0.85rem;font-size:0.84rem;"
              role="status"
            >
              <div><strong>Resultado:</strong> ${escapeHtml(state.gemini.lastTestMessage)}</div>
              ${
                state.gemini.lastTestLatencyMs
                  ? `<div class="meta-mono" style="margin-top:0.2rem;">Latencia medida: ${state.gemini.lastTestLatencyMs} ms</div>`
                  : ''
              }
            </div>
          `
              : ''
          }
        </section>

        <!-- 2. Enrutamiento inteligente de modelos -->
        <section class="field-group" aria-labelledby="routing-heading">
          <h2 id="routing-heading" class="section-heading">Enrutamiento inteligente de modelos</h2>
          <p style="font-size:0.84rem;color:var(--ink-secondary);">
            ImpulsoClaro elige el modelo adecuado según la complejidad para cuidar tu cuota y velocidad.
          </p>

          <div class="grid-2" style="margin-top:0.35rem;">
            ${(
              [
                ['auto', 'Automático inteligente', 'Flash-Lite para captura/galleta; Gemini 4 Hydrogen/Neon para desglose y desbloqueo.'],
                ['eco', 'Modo Ahorro', 'Usa Gemini 3.5 Flash-Lite en todo para máxima rapidez y mínimo consumo.'],
                ['power', 'Máxima Precisión', 'Usa Gemini 4 Hydrogen / Neon para respuestas más ricas y contextuales.'],
                ['custom', 'Personalizado por tarea', 'Elige manualmente qué modelo atiende cada función.']
              ] as Array<[RoutingMode, string, string]>
            )
              .map(
                ([mode, title, desc]) => `
              <button
                type="button"
                class="surface-card"
                style="text-align:left;padding:0.75rem 0.9rem;${state.gemini.routingMode === mode ? 'border-color:var(--accent-primary);background:var(--accent-soft);' : ''}"
                data-action="set-routing-mode"
                data-mode="${mode}"
              >
                <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(title)}</div>
                <div style="font-size:0.78rem;color:var(--ink-secondary);margin-top:0.2rem;">${escapeHtml(desc)}</div>
              </button>
            `
              )
              .join('')}
          </div>

          <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.84rem;margin-top:0.6rem;cursor:pointer;">
            <input
              type="checkbox"
              ${state.gemini.allowFallback ? 'checked' : ''}
              data-action="toggle-fallback"
            />
            <span>Respaldo automático si un modelo supera cuota (cambia al siguiente disponible o al motor local)</span>
          </label>
        </section>

        <!-- 3. Asignación por tarea (visible siempre, editable en personalizado) -->
        <section class="field-group">
          <h3 class="field-label">Mapa por tarea ${state.gemini.routingMode === 'custom' ? '(editable)' : '(referencia)'}</h3>
          <div class="model-table">
            ${(Object.keys(TASK_TYPE_LABELS) as RoutingTaskType[])
              .map((taskType) => {
                const info = TASK_TYPE_LABELS[taskType];
                const currentModel = state.gemini.customModels[taskType];
                return `
                  <div class="model-row">
                    <div style="min-width:190px;flex:1;">
                      <div style="font-weight:600;font-size:0.85rem;">${escapeHtml(info.title)}</div>
                      <div style="font-size:0.76rem;color:var(--ink-muted);">${escapeHtml(info.subtitle)}</div>
                    </div>
                    ${
                      state.gemini.routingMode === 'custom'
                        ? `
                      <select
                        class="select-input"
                        style="width:auto;font-size:0.8rem;padding:0.3rem 0.55rem;"
                        aria-label="Modelo para ${escapeHtml(info.title)}"
                        data-action="set-custom-model"
                        data-task-type="${taskType}"
                      >
                        ${GEMINI_MODELS.map(
                          (m) =>
                            `<option value="${m.id}" ${currentModel === m.id ? 'selected' : ''}>${m.label} (${m.tier})</option>`
                        ).join('')}
                      </select>
                    `
                        : `<span class="meta-mono">${escapeHtml(currentModel)}</span>`
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- 4. Registro reciente de enrutamiento -->
        ${
          state.routingLogs.length > 0
            ? `
          <section class="field-group">
            <h3 class="field-label">Últimas decisiones de enrutamiento</h3>
            <div class="model-table">
              ${state.routingLogs
                .slice(-4)
                .reverse()
                .map(
                  (log) => `
                <div class="model-row" style="font-size:0.78rem;">
                  <div>
                    <strong>${escapeHtml(TASK_TYPE_LABELS[log.taskType].title)}</strong>
                    <div style="color:var(--ink-muted);">${escapeHtml(log.reason)}</div>
                  </div>
                  <div class="meta-mono">
                    ${escapeHtml(log.modelUsed)} · ${log.latencyMs}ms${log.fallbackApplied ? ' · respaldo' : ''}
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </section>
        `
            : ''
        }
      `
          : meta.activeTab === 'tone'
            ? `
        <section class="field-group">
          <h2 class="section-heading">Personalidad del asistente</h2>
          <p style="font-size:0.86rem;color:var(--ink-secondary);">
            Elige cómo te habla ImpulsoClaro en tus desgloses, mensajes de ánimo y galletas de la fortuna.
          </p>
          <div class="model-table" style="margin-top:0.5rem;">
            ${(Object.keys(TONE_LABELS) as AiTone[])
              .map((toneKey) => {
                const t = TONE_LABELS[toneKey];
                const active = state.preferences.tone === toneKey;
                return `
                  <button
                    type="button"
                    class="surface-card"
                    style="text-align:left;${active ? 'border-color:var(--accent-primary);background:var(--accent-soft);' : ''}"
                    data-action="set-tone"
                    data-tone="${toneKey}"
                  >
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong style="font-size:0.95rem;">${escapeHtml(t.name)}</strong>
                      <span class="status-pill ${active ? 'is-ok' : ''}">${active ? 'Activo' : escapeHtml(t.badge)}</span>
                    </div>
                    <p style="font-size:0.83rem;color:var(--ink-secondary);margin-top:0.2rem;">${escapeHtml(t.subtitle)}</p>
                    <p style="font-size:0.82rem;font-style:italic;color:var(--ink-muted);margin-top:0.4rem;">“${escapeHtml(t.sample)}”</p>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>
      `
            : meta.activeTab === 'appearance'
              ? `
        <section class="field-group">
          <h2 class="section-heading">Tema y descanso visual</h2>
          <p style="font-size:0.86rem;color:var(--ink-secondary);">
            Paletas diseñadas sin reflejos bruscos para reducir fatiga ocular y sobreestimulación.
          </p>
          <div class="grid-2" style="margin-top:0.5rem;">
            ${(
              [
                ['sistema', 'Seguir al sistema', 'Alterna automático entre Papel Claro y Noche Serena.'],
                ['claro', 'Papel Claro', 'Fondo cálido tipo papel avena de alto confort.'],
                ['oscuro', 'Noche Serena', 'Carbón profundo con texto hueso suave (sin azul intenso).'],
                ['salvia', 'Salvia Suave', 'Paleta botánica verdosa de muy bajo cansancio visual.'],
                ['arena', 'Arena Cálida', 'Tono sepia tibio de luz cálida anti-brillo.']
              ] as Array<[ThemeMode, string, string]>
            )
              .map(
                ([themeKey, label, desc]) => `
              <button
                type="button"
                class="surface-card"
                style="text-align:left;${state.preferences.theme === themeKey ? 'border-color:var(--accent-primary);background:var(--accent-soft);' : ''}"
                data-action="set-theme"
                data-theme="${themeKey}"
              >
                <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(label)}</div>
                <div style="font-size:0.78rem;color:var(--ink-secondary);margin-top:0.2rem;">${escapeHtml(desc)}</div>
              </button>
            `
              )
              .join('')}
          </div>

          <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.88rem;margin-top:0.85rem;cursor:pointer;">
            <input
              type="checkbox"
              ${state.preferences.lightViewMode ? 'checked' : ''}
              data-action="toggle-light-view"
            />
            <span>Activar <strong>Vista Ligera</strong> por defecto (muestra solo las 3 primeras tareas en Hoy)</span>
          </label>
        </section>
      `
              : `
        <section class="surface-soft">
          <h2 class="section-heading" style="margin-bottom:0.4rem;">Sincronización y respaldo en la nube</h2>
          <p style="font-size:0.84rem;color:var(--ink-secondary);margin-bottom:0.75rem;">
            Tus tareas, rutinas y estados de ánimo siempre se guardan en este navegador (LocalStorage + IndexedDB). Usa un código de espacio para sincronizar con el servidor local sin enviar tu API Key.
          </p>

          <div class="field-group">
            <label for="workspace-sync-id" class="field-label">Código de espacio</label>
            <div class="input-with-btn">
              <input
                id="workspace-sync-id"
                class="text-input"
                value="${escapeHtml(state.preferences.workspaceId)}"
                data-action="edit-workspace-id"
              />
              <button type="button" class="btn btn-primary btn-sm" data-action="sync-push">Guardar nube</button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="sync-pull">Traer nube</button>
            </div>
            <div class="meta-mono" style="margin-top:0.35rem;">
              Estado: ${escapeHtml(meta.syncStatus)}${meta.lastSyncMessage ? ` · ${escapeHtml(meta.lastSyncMessage)}` : ''}
            </div>
          </div>
        </section>

        <section class="surface-card">
          <h3 class="section-heading" style="margin-bottom:0.65rem;">Exportar e importar datos</h3>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
            <button type="button" id="export-json-btn" class="btn btn-secondary btn-sm" data-action="export-json">
              ⬇ Exportar respaldo JSON
            </button>
            <button type="button" id="copy-markdown-btn" class="btn btn-secondary btn-sm" data-action="copy-markdown">
              📋 Copiar plan de hoy (Markdown)
            </button>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              ⬆ Importar JSON
              <input id="import-json-input" type="file" accept=".json,application/json" class="visually-hidden" data-action="import-json" />
            </label>
          </div>
          <div style="margin-top:0.75rem;display:flex;gap:1rem;font-size:0.82rem;">
            <label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;">
              <input type="radio" name="importMode" value="merge" ${meta.importMode === 'merge' ? 'checked' : ''} data-action="set-import-mode" />
              Combinar con lo actual
            </label>
            <label style="display:flex;align-items:center;gap:0.35rem;cursor:pointer;">
              <input type="radio" name="importMode" value="replace" ${meta.importMode === 'replace' ? 'checked' : ''} data-action="set-import-mode" />
              Reemplazar todo
            </label>
          </div>

          <div style="margin-top:1rem;padding-top:0.85rem;border-top:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
            <span style="font-size:0.82rem;color:var(--ink-muted);">¿Quieres empezar con los datos de ejemplo limpios?</span>
            <button type="button" class="btn btn-danger btn-sm" data-action="reset-demo-data">Restablecer datos de ejemplo</button>
          </div>
        </section>
      `
      }
    </div>

    <div class="dialog-footer">
      <button type="button" class="btn btn-primary" data-action="close-settings">Listo</button>
    </div>
  `;
}
