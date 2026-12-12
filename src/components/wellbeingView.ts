import { getLocalDateIso, MOOD_META, TONE_LABELS } from '../data/defaults.js';
import type { AppState, MoodEntry, MoodType } from '../types.js';
import { escapeHtml, formatShortDayEs } from '../utils/dialogHelpers.js';

function renderMoodTrendSvg(moods: MoodEntry[]): string {
  const days = Array.from({ length: 7 }, (_, i) => getLocalDateIso(i - 6));
  const byDate = new Map<string, MoodEntry>();
  for (const m of moods) {
    byDate.set(m.date, m);
  }

  const width = 560;
  const height = 168;
  const padX = 58;
  const padY = 24;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points: Array<{ x: number; y: number; date: string; entry?: MoodEntry }> = days.map(
    (date, i) => {
      const entry = byDate.get(date);
      const score = entry ? MOOD_META[entry.mood].score : null;
      const x = padX + (usableW / (days.length - 1)) * i;
      const y =
        score !== null ? padY + usableH - ((score - 1) / 4) * usableH : padY + usableH * 0.5;
      return { x, y, date, entry };
    }
  );

  const validPoints = points.filter((p) => p.entry);
  const pathD = validPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const gridLines = [1, 3, 5]
    .map((lvl) => {
      const y = padY + usableH - ((lvl - 1) / 4) * usableH;
      const label = lvl === 5 ? 'Alto' : lvl === 3 ? 'Medio' : 'Bajo';
      return `
        <line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="4 4" />
        <text x="6" y="${y + 4}" fill="var(--ink-muted)" font-size="12" font-family="var(--font-mono)">${label}</text>
      `;
    })
    .join('');

  return `
    <div class="chart-wrap">
      <svg
        viewBox="0 0 ${width} ${height}"
        style="width:100%;min-width:320px;height:auto;display:block;"
        role="img"
        aria-label="Tendencia emocional de los últimos 7 días"
      >
        ${gridLines}
        ${
          validPoints.length > 1
            ? `<path d="${pathD}" fill="none" stroke="var(--accent-primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
            : ''
        }
        ${points
          .map((p) => {
            const { weekday } = formatShortDayEs(p.date);
            const dotColor = p.entry ? MOOD_META[p.entry.mood].color : 'var(--border-strong)';
            const label = p.entry
              ? `${MOOD_META[p.entry.mood].emoji} ${MOOD_META[p.entry.mood].label} (${p.entry.energy}/5)`
              : 'Sin registro';
            return `
              <g>
                <text x="${p.x}" y="${height - 4}" text-anchor="middle" fill="var(--ink-muted)" font-size="12">${weekday}</text>
                ${
                  p.entry
                    ? `
                  <circle cx="${p.x}" cy="${p.y}" r="7" fill="${dotColor}" stroke="var(--bg-surface)" stroke-width="2">
                    <title>${escapeHtml(p.date)}: ${escapeHtml(label)}</title>
                  </circle>
                `
                    : `
                  <circle cx="${p.x}" cy="${p.y}" r="4" fill="none" stroke="var(--border-strong)" stroke-width="1.5" stroke-dasharray="2 2">
                    <title>${escapeHtml(p.date)}: Sin registro</title>
                  </circle>
                `
                }
              </g>
            `;
          })
          .join('')}
      </svg>
    </div>
  `;
}

export function renderWellbeingView(state: AppState): string {
  const todayIso = getLocalDateIso(0);
  const todayMood = state.moods.find((m) => m.date === todayIso);
  const todayFortune = state.fortunes.find((f) => f.date === todayIso);
  const recentMoods = [...state.moods].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

  const avgEnergy =
    recentMoods.length > 0
      ? (recentMoods.reduce((s, m) => s + m.energy, 0) / recentMoods.length).toFixed(1)
      : '3.0';

  const toneInfo = TONE_LABELS[state.preferences.tone];

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Bienestar emocional y chispazos</h1>
        <p class="page-subtitle">
          Observa tu energía con amabilidad y abre tu mensaje diario tipo galleta de la fortuna.
        </p>
      </div>
    </section>

    <!-- Check-in emocional completo -->
    <section class="surface-card" aria-labelledby="mood-checkin-heading">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.85rem;">
        <h2 id="mood-checkin-heading" class="section-heading">Chequeo emocional de hoy</h2>
        <span class="meta-mono">Promedio últimos días: ${avgEnergy}/5 energía</span>
      </div>

      <form id="mood-checkin-form" style="display:flex;flex-direction:column;gap:0.9rem;">
        <div class="mood-pills" role="radiogroup" aria-label="Cómo me siento hoy">
          ${(Object.keys(MOOD_META) as MoodType[])
            .map((key) => {
              const info = MOOD_META[key];
              const checked = (todayMood?.mood ?? 'neutral') === key;
              return `
                <label class="mood-pill" style="cursor:pointer;">
                  <input type="radio" name="mood" value="${key}" ${checked ? 'checked' : ''} class="visually-hidden" />
                  <span>${info.emoji}</span>
                  <span>${info.label}</span>
                </label>
              `;
            })
            .join('')}
        </div>

        <div class="grid-2">
          <div class="field-group">
            <label for="mood-energy-range" class="field-label">
              Nivel de batería mental (<span id="mood-energy-readout" class="meta-mono">${todayMood?.energy ?? 3}/5</span>)
            </label>
            <input
              id="mood-energy-range"
              name="energy"
              type="range"
              min="1"
              max="5"
              value="${todayMood?.energy ?? 3}"
            />
          </div>

          <div class="field-group">
            <label for="mood-note-input" class="field-label">Nota breve (opcional)</label>
            <input
              id="mood-note-input"
              name="note"
              class="text-input"
              placeholder="Ej: Dormí regular, pero con música arranco mejor"
              value="${escapeHtml(todayMood?.note ?? '')}"
            />
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary btn-sm">Guardar chequeo de hoy</button>
        </div>
      </form>
    </section>

    <!-- Tendencia emocional -->
    <section class="surface-card" aria-labelledby="mood-trend-heading">
      <h2 id="mood-trend-heading" class="section-heading" style="margin-bottom:0.65rem;">
        Tendencia de ánimo (últimos 7 días)
      </h2>
      ${renderMoodTrendSvg(state.moods)}
      ${
        recentMoods.length > 0
          ? `
        <div style="display:flex;flex-direction:column;gap:0.45rem;margin-top:0.85rem;">
          ${recentMoods
            .slice(0, 4)
            .map((m) => {
              const info = MOOD_META[m.mood];
              return `
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem;font-size:0.84rem;padding:0.45rem 0.65rem;border-radius:var(--radius-sm);background:var(--bg-canvas);">
                  <span class="meta-mono">${escapeHtml(m.date)}</span>
                  <span>${info.emoji} <strong>${info.label}</strong></span>
                  <span class="meta-mono">(${m.energy}/5)</span>
                  ${m.note ? `<span style="color:var(--ink-secondary);">— ${escapeHtml(m.note)}</span>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      `
          : ''
      }
    </section>

    <!-- Galleta de la fortuna expandida -->
    <section class="surface-card" aria-labelledby="fortune-showcase-heading">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.85rem;">
        <div>
          <h2 id="fortune-showcase-heading" class="section-heading">Galleta de la fortuna diaria</h2>
          <p style="font-size:0.83rem;color:var(--ink-secondary);">
            Tono actual: <strong>${escapeHtml(toneInfo.name)}</strong>
          </p>
        </div>
        <button type="button" class="btn btn-warm btn-sm" data-action="crack-fortune">
          ${todayFortune?.cracked ? '↻ Abrir otra galleta' : '🥠 Abrir galleta de hoy'}
        </button>
      </div>

      ${
        todayFortune?.cracked
          ? `
        <div class="fortune-slip" style="padding:1rem 1.15rem;">
          <p class="fortune-quote" style="font-size:1.15rem;">“${escapeHtml(todayFortune.message)}”</p>
          <p style="font-size:0.875rem;color:var(--ink-secondary);margin-top:0.65rem;">
            <strong>Micro-reto de 1 minuto:</strong> ${escapeHtml(todayFortune.challenge)}
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.75rem;">
            <button
              type="button"
              class="btn ${todayFortune.challengeCompleted ? 'btn-primary' : 'btn-secondary'} btn-sm"
              data-action="toggle-fortune-challenge"
              data-fortune-id="${escapeHtml(todayFortune.id)}"
            >
              ${todayFortune.challengeCompleted ? '✓ Reto cumplido' : 'Marcar micro-reto cumplido'}
            </button>
            <button
              type="button"
              class="btn ${todayFortune.savedFavorite ? 'btn-warm' : 'btn-ghost'} btn-sm"
              data-action="toggle-fortune-fav"
              data-fortune-id="${escapeHtml(todayFortune.id)}"
            >
              ${todayFortune.savedFavorite ? '★ Guardada en favoritas' : '☆ Guardar en favoritas'}
            </button>
            <span class="meta-mono" style="align-self:center;margin-left:auto;">
              Fuente: ${todayFortune.source === 'gemini' ? 'Gemini IA' : 'Banco local'}
            </span>
          </div>
        </div>
      `
          : `
        <div class="surface-soft" style="text-align:center;padding:1.4rem;">
          <p style="font-size:0.9375rem;">Tu galleta de hoy te espera cerrada.</p>
          <button type="button" class="btn btn-warm" style="margin-top:0.75rem;" data-action="crack-fortune">
            🥠 Romper galleta ahora
          </button>
        </div>
      `
      }

      ${
        state.fortunes.filter((f) => f.savedFavorite).length > 0
          ? `
        <div style="margin-top:1rem;">
          <h3 style="font-size:0.875rem;font-weight:700;margin-bottom:0.5rem;">Chispazos guardados</h3>
          <div style="display:flex;flex-direction:column;gap:0.45rem;">
            ${state.fortunes
              .filter((f) => f.savedFavorite)
              .slice(-5)
              .reverse()
              .map(
                (f) => `
              <div style="padding:0.55rem 0.75rem;border-radius:var(--radius-sm);background:var(--bg-canvas);font-size:0.85rem;">
                <span class="fortune-quote" style="font-size:0.95rem;">“${escapeHtml(f.message)}”</span>
                <span class="meta-mono" style="margin-left:0.5rem;">(${escapeHtml(f.date)})</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }
    </section>
  `;
}
