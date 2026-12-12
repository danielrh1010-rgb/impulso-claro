import { FORTUNE_BANK, getLocalDateIso } from '../data/defaults.js';
import type {
  AiTone,
  Category,
  EnergyLevel,
  FortuneTemplate,
  MicroStep,
  MoodType,
  ParsedCaptureTask,
  Task,
  TimeSlot
} from '../types.js';

const WEEKDAYS_ES: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6
};

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function nextWeekdayIso(baseIso: string, targetDay: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  const current = dt.getDay();
  let diff = (targetDay - current + 7) % 7;
  if (diff === 0) diff = 7;
  return addDaysIso(baseIso, diff);
}

function detectCategory(text: string, categories: Category[]): string {
  const lower = text.toLowerCase();
  const rules: Array<{ patterns: RegExp; preferIds: string[]; keywordMatch: string[] }> = [
    {
      patterns: /\b(pagar|factura|banco|recibo|transferencia|súper|super|mercado|comprar|farmacia|cita|correo|llamar|enviar|trámite|tramite|internet)\b/,
      preferIds: ['cat-recados'],
      keywordMatch: ['recado', 'compra', 'trámite', 'hogar']
    },
    {
      patterns: /\b(limpiar|lavar|cocinar|ordenar|ropa|platos|basura|casa|cuarto|habitación|habitacion|mochila|mesa)\b/,
      preferIds: ['cat-casa'],
      keywordMatch: ['casa', 'vida', 'hogar']
    },
    {
      patterns: /\b(agua|caminar|respirar|descans|dormir|meditar|estirar|terapia|ejercicio|pausa|salud|yoga|correr)\b/,
      preferIds: ['cat-bienestar'],
      keywordMatch: ['bienestar', 'salud', 'calma']
    },
    {
      patterns: /\b(estudiar|leer|examen|clase|tarea|física|fisica|matemática|matematica|código|codigo|proyecto|tesis|curso|apuntes|informe)\b/,
      preferIds: ['cat-estudio'],
      keywordMatch: ['estudio', 'proyecto', 'aprender']
    }
  ];

  for (const rule of rules) {
    if (rule.patterns.test(lower)) {
      const exact = categories.find((c) => rule.preferIds.includes(c.id));
      if (exact) return exact.id;
      const byName = categories.find((c) =>
        rule.keywordMatch.some((kw) => c.name.toLowerCase().includes(kw))
      );
      if (byName) return byName.id;
    }
  }

  for (const cat of categories) {
    const words = cat.name.toLowerCase().split(/\s+/);
    if (words.some((w) => w.length > 3 && lower.includes(w))) {
      return cat.id;
    }
  }

  return categories[0]?.id ?? 'cat-enfoque';
}

function parseDateFromChunk(chunk: string, todayIso: string): {
  date: string;
  inheritedHint: boolean;
  cleaned: string;
} {
  let cleaned = chunk;
  if (/\bpasado\s+mañana\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\bpasado\s+mañana\b/gi, '').trim();
    return { date: addDaysIso(todayIso, 2), inheritedHint: true, cleaned };
  }
  if (/\bmañana\b/i.test(cleaned) && !/\bpor la mañana\b/i.test(cleaned) && !/\ben la mañana\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\b(?:para\s+)?mañana\b/gi, '').trim();
    return { date: addDaysIso(todayIso, 1), inheritedHint: true, cleaned };
  }
  if (/\b(?:para\s+)?hoy\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\b(?:para\s+)?hoy\b/gi, '').trim();
    return { date: todayIso, inheritedHint: true, cleaned };
  }

  for (const [dayName, dayIdx] of Object.entries(WEEKDAYS_ES)) {
    const rx = new RegExp(`\\b(?:el\\s+|para\\s+el\\s+)?${dayName}\\b`, 'i');
    if (rx.test(cleaned)) {
      cleaned = cleaned.replace(rx, '').trim();
      return { date: nextWeekdayIso(todayIso, dayIdx), inheritedHint: true, cleaned };
    }
  }

  return { date: todayIso, inheritedHint: false, cleaned };
}

function parseTimeFromChunk(chunk: string): {
  timeSlot: TimeSlot;
  scheduledTime?: string;
  cleaned: string;
} {
  let cleaned = chunk;
  let timeSlot: TimeSlot = 'sin_hora';
  let scheduledTime: string | undefined;

  // Explicit 24h or am/pm times: "a las 10", "a las 18:30", "a las 4pm", "4:30 pm"
  const explicitMatch = cleaned.match(/\b(?:a\s+las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|h|hrs)?\b/i);
  if (explicitMatch && (/\ba\s+las\b/i.test(explicitMatch[0]) || explicitMatch[2] || explicitMatch[3])) {
    let hour = Number(explicitMatch[1]);
    const mins = explicitMatch[2] ? Number(explicitMatch[2]) : 0;
    const meridiem = explicitMatch[3]?.toLowerCase();

    if (hour >= 0 && hour <= 23 && mins >= 0 && mins <= 59) {
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      if (!meridiem && hour <= 6 && /\btarde|noche\b/i.test(cleaned)) hour += 12;

      scheduledTime = `${String(hour).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
      if (hour < 12) timeSlot = 'mañana';
      else if (hour < 19) timeSlot = 'tarde';
      else timeSlot = 'noche';

      cleaned = cleaned.replace(explicitMatch[0], '').trim();
    }
  }

  if (/\b(?:por|en|de)\s+la\s+mañana\b/i.test(cleaned)) {
    if (timeSlot === 'sin_hora') timeSlot = 'mañana';
    if (!scheduledTime) scheduledTime = '09:30';
    cleaned = cleaned.replace(/\b(?:por|en|de)\s+la\s+mañana\b/gi, '').trim();
  } else if (/\bal\s+mediod[ií]a\b/i.test(cleaned)) {
    if (timeSlot === 'sin_hora') timeSlot = 'tarde';
    if (!scheduledTime) scheduledTime = '12:30';
    cleaned = cleaned.replace(/\bal\s+mediod[ií]a\b/gi, '').trim();
  } else if (/\b(?:por|en|de)\s+la\s+tarde\b/i.test(cleaned)) {
    if (timeSlot === 'sin_hora') timeSlot = 'tarde';
    if (!scheduledTime) scheduledTime = '16:00';
    cleaned = cleaned.replace(/\b(?:por|en|de)\s+la\s+tarde\b/gi, '').trim();
  } else if (/\b(?:por|en|de)\s+la\s+noche\b/i.test(cleaned)) {
    if (timeSlot === 'sin_hora') timeSlot = 'noche';
    if (!scheduledTime) scheduledTime = '20:00';
    cleaned = cleaned.replace(/\b(?:por|en|de)\s+la\s+noche\b/gi, '').trim();
  }

  return { timeSlot, scheduledTime, cleaned };
}

function parseDurationFromChunk(chunk: string): {
  minutes: number;
  cleaned: string;
} {
  let cleaned = chunk;
  if (/\bmedia\s+hora\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\b(?:unos?\s+|durante\s+)?media\s+hora\b/gi, '').trim();
    return { minutes: 30, cleaned };
  }
  const hourMatch = cleaned.match(/\b(?:durante\s+|unos?\s+)?(\d+(?:[.,]\d+)?)\s*(?:h|hora|horas)\b/i);
  if (hourMatch) {
    const val = Number(hourMatch[1].replace(',', '.'));
    cleaned = cleaned.replace(hourMatch[0], '').trim();
    return { minutes: Math.min(90, Math.max(10, Math.round(val * 60))), cleaned };
  }
  const minMatch = cleaned.match(/\b(?:durante\s+|unos?\s+)?(\d{1,3})\s*(?:min|mins|minuto|minutos)\b/i);
  if (minMatch) {
    const val = Number(minMatch[1]);
    cleaned = cleaned.replace(minMatch[0], '').trim();
    return { minutes: Math.min(90, Math.max(2, val)), cleaned };
  }

  // ADHD-friendly realistic default estimation
  if (/\b(llamar|pagar|enviar|agua|revisar|confirmar|responder)\b/i.test(cleaned)) {
    return { minutes: 5, cleaned };
  }
  if (/\b(informe|proyecto|presentaci|tesis|organizar|limpiar\s+todo|estudiar)\b/i.test(cleaned)) {
    return { minutes: 25, cleaned };
  }
  return { minutes: 15, cleaned };
}

function splitDumpIntoClauses(rawText: string): string[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[•·●]/g, '\n')
    .trim();

  if (!normalized) return [];

  const firstPass = normalized
    .split(/\n+|;+|\.(?=\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const part of firstPass) {
    const sub = part
      .split(/\s+(?:y\s+luego|y\s+después|y\s+despues|y\s+también|y\s+tambien|además|ademas|luego|después|despues)\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const s of sub) {
      // Split "X y VERB Y" cleanly when both sides look like distinct actions
      const andMatch = s.split(/\s+y\s+(?=(?:pagar|comprar|estudiar|leer|llamar|enviar|hacer|limpiar|ordenar|preparar|revisar|terminar|escribir|mandar|sacar|ir|ver)\b)/i);
      for (const piece of andMatch) {
        const cleanPiece = piece.replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '').trim();
        if (cleanPiece.length > 1) clauses.push(cleanPiece);
      }
    }
  }

  return clauses;
}

function capitalizeSentence(text: string): string {
  const clean = text.replace(/\s{2,}/g, ' ').replace(/^[\s,.\-]+|[\s,.\-]+$/g, '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function parseNaturalLanguageCapture(
  rawText: string,
  categories: Category[],
  todayIso = getLocalDateIso(0)
): ParsedCaptureTask[] {
  const clauses = splitDumpIntoClauses(rawText);
  if (clauses.length === 0) return [];

  let carriedDate = todayIso;

  return clauses
    .map((clause) => {
      const dateInfo = parseDateFromChunk(clause, todayIso);
      const effectiveDate = dateInfo.inheritedHint ? dateInfo.date : carriedDate;
      if (dateInfo.inheritedHint) {
        carriedDate = dateInfo.date;
      }

      const timeInfo = parseTimeFromChunk(dateInfo.cleaned);
      const durationInfo = parseDurationFromChunk(timeInfo.cleaned);
      const title = capitalizeSentence(durationInfo.cleaned) || capitalizeSentence(clause);

      const lower = clause.toLowerCase();
      const isHeavy =
        durationInfo.minutes >= 25 ||
        /\b(informe|proyecto|tesis|agobia|bloqueo|grande|difícil|dificil|limpiar|organizar|estudiar|presentaci)\b/i.test(
          lower
        );
      const energy: EnergyLevel = isHeavy
        ? 'alta'
        : durationInfo.minutes <= 8
          ? 'suave'
          : 'media';

      const suggestMicroSteps = isHeavy;
      const microSteps = suggestMicroSteps
        ? generateLocalMicroSteps(title, 'directo').steps.slice(0, 3).map((s) => s.text)
        : undefined;

      return {
        title,
        categoryId: detectCategory(clause, categories),
        scheduledDate: effectiveDate,
        timeSlot: timeInfo.timeSlot,
        scheduledTime: timeInfo.scheduledTime,
        estimatedMinutes: durationInfo.minutes,
        energy,
        suggestMicroSteps,
        microSteps
      };
    })
    .filter((t) => t.title.length > 0);
}

export function generateLocalMicroSteps(
  taskTitle: string,
  tone: AiTone,
  targetSubStep?: string
): { steps: Array<{ text: string; estimatedMinutes: number }>; encouragement: string } {
  const cleanTitle = taskTitle.trim();
  const lower = cleanTitle.toLowerCase();

  if (targetSubStep) {
    return {
      steps: [
        { text: `Acercarte al lugar o abrir solo la pantalla de: "${targetSubStep}"`, estimatedMinutes: 1 },
        { text: `Completar únicamente los primeros 60 segundos sin juzgar el resultado`, estimatedMinutes: 2 }
      ],
      encouragement: buildToneEncouragement(tone, 'subsplit')
    };
  }

  let steps: Array<{ text: string; estimatedMinutes: number }>;

  if (/\b(informe|ensayo|documento|escribir|correo|mensaje|presentaci|resumen)\b/.test(lower)) {
    steps = [
      { text: `Abrir el archivo o borrador de "${cleanTitle}" y poner solo el título`, estimatedMinutes: 2 },
      { text: 'Volcar 3 ideas sueltas en viñetas sin preocuparte por la redacción', estimatedMinutes: 4 },
      { text: 'Desarrollar solo el primer punto durante 6 minutos', estimatedMinutes: 6 },
      { text: 'Dar una lectura rápida de cierre y guardar el avance', estimatedMinutes: 3 }
    ];
  } else if (/\b(estudiar|leer|examen|física|fisica|clase|curso|apuntes|repasar)\b/.test(lower)) {
    steps = [
      { text: 'Sacar cuaderno o abrir el PDF en la página exacta', estimatedMinutes: 2 },
      { text: 'Hojear títulos y subrayar 2 conceptos clave', estimatedMinutes: 4 },
      { text: 'Resolver un único ejercicio corto o explicar una idea en voz alta', estimatedMinutes: 6 },
      { text: 'Anotar dónde retomar la próxima vez para cerrar sin fricción', estimatedMinutes: 2 }
    ];
  } else if (/\b(limpiar|ordenar|casa|cuarto|cocina|escritorio|ropa|platos)\b/.test(lower)) {
    steps = [
      { text: 'Poner música suave o un cronómetro visible de 5 minutos', estimatedMinutes: 1 },
      { text: 'Recoger primero solo basura o cosas fuera de sitio a la vista', estimatedMinutes: 3 },
      { text: 'Agrupar objetos parecidos en una sola zona o cesta', estimatedMinutes: 4 },
      { text: 'Despejar la superficie principal y darte por satisfecho', estimatedMinutes: 3 }
    ];
  } else if (/\b(pagar|factura|banco|trámite|tramite|cita|llamar|enviar)\b/.test(lower)) {
    steps = [
      { text: 'Tener a mano el dato clave (referencia, teléfono o app)', estimatedMinutes: 2 },
      { text: 'Abrir la plataforma o iniciar el mensaje con una frase simple', estimatedMinutes: 3 },
      { text: 'Completar el envío o confirmación y guardar captura de pantalla', estimatedMinutes: 3 }
    ];
  } else {
    steps = [
      { text: `Preparar lo mínimo necesario para "${cleanTitle}" sobre tu mesa`, estimatedMinutes: 2 },
      { text: 'Definir cómo se ve "suficientemente bien" hoy y hacer el primer bloque de 5 min', estimatedMinutes: 5 },
      { text: 'Revisar qué falta y decidir si sigues 5 min más o lo guardas', estimatedMinutes: 3 }
    ];
  }

  return {
    steps,
    encouragement: buildToneEncouragement(tone, 'breakdown')
  };
}

export function buildToneEncouragement(
  tone: AiTone,
  kind: 'breakdown' | 'subsplit' | 'step_done' | 'task_done' | 'replan'
): string {
  const table: Record<AiTone, Record<typeof kind, string>> = {
    motivador: {
      breakdown: '¡Listo! No mires toda la escalera, solo el primer escalón de 2 minutos.',
      subsplit: 'Lo hicimos tamaño bolsillo. Con 60 segundos ya ganas impulso.',
      step_done: '¡Otro micro-paso fuera! Tu impulso ya está en marcha.',
      task_done: '¡Misión cumplida! Celebra este avance real, aunque haya sido paso a paso.',
      replan: 'Acomodamos tu día para que puedas ganar tracción sin agotarte.'
    },
    humoristico: {
      breakdown: 'Tarea partida en trocitos inofensivos. Ahora ya no muerde.',
      subsplit: 'Versión microscópica activada: casi que se hace sola mientras parpadeas.',
      step_done: '¡Boom! Tu cerebro acaba de recibir una dosis legal de dopamina.',
      task_done: '¡Tachada! Un dragón menos vigilando tu lista.',
      replan: 'Reorganizamos el tablero sin dramas ni multas por retraso.'
    },
    directo: {
      breakdown: 'Pasos ordenados de menor a mayor fricción. Empieza por el primero.',
      subsplit: 'Paso reducido a acciones físicas de 1-2 minutos.',
      step_done: 'Paso completado. Pasa al siguiente o detente aquí.',
      task_done: 'Tarea cerrada. Continúa cuando estés listo.',
      replan: 'Prioridades reordenadas según energía y bloques disponibles.'
    },
    calmado: {
      breakdown: 'Todo es más liviano en partes pequeñas. Quédate solo con el primer paso.',
      subsplit: 'Sin prisa: un gesto diminuto también cuenta como cuidar tu ritmo.',
      step_done: 'Bien hecho. Respira un segundo antes de decidir si sigues.',
      task_done: 'Soltaste un peso del día. Date un momento de calma.',
      replan: 'Tu agenda ahora respira contigo: primero lo amable, después lo demás.'
    }
  };

  return table[tone][kind];
}

export function pickLocalFortune(
  tone: AiTone,
  _mood: MoodType | undefined,
  recentlyUsedMessages: string[]
): FortuneTemplate {
  const pool = FORTUNE_BANK.filter((item) => item.tone === tone);
  const fresh = pool.filter((item) => !recentlyUsedMessages.includes(item.message));
  const candidates = fresh.length > 0 ? fresh : pool;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? FORTUNE_BANK[0];
}

export function compassionateReplanLocal(
  tasks: Task[],
  mood: MoodType | undefined,
  tone: AiTone
): {
  reorderedIds: string[];
  slotUpdates: Array<{ id: string; timeSlot: TimeSlot }>;
  coachMessage: string;
} {
  const pending = tasks.filter((t) => !t.completed && !t.released);
  const lowEnergyMode = mood === 'saturado' || mood === 'baja_bateria';

  const energyScore: Record<EnergyLevel, number> = {
    suave: 1,
    media: 2,
    alta: 3
  };

  const sorted = [...pending].sort((a, b) => {
    if (lowEnergyMode) {
      const eDiff = energyScore[a.energy] - energyScore[b.energy];
      if (eDiff !== 0) return eDiff;
      return a.estimatedMinutes - b.estimatedMinutes;
    }
    const timeDiff = a.estimatedMinutes - b.estimatedMinutes;
    if (Math.abs(timeDiff) > 5) return timeDiff;
    return energyScore[a.energy] - energyScore[b.energy];
  });

  const slotUpdates = sorted.map((task, idx) => {
    let timeSlot: TimeSlot = task.timeSlot;
    if (task.timeSlot === 'sin_hora') {
      if (idx === 0) timeSlot = 'mañana';
      else if (idx <= 2) timeSlot = 'tarde';
      else timeSlot = 'noche';
    } else if (lowEnergyMode && task.energy === 'alta' && task.timeSlot === 'mañana') {
      timeSlot = 'tarde';
    }
    return { id: task.id, timeSlot };
  });

  return {
    reorderedIds: sorted.map((t) => t.id),
    slotUpdates,
    coachMessage: buildToneEncouragement(tone, 'replan')
  };
}

export function createMicroStepId(): string {
  return `ms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function toMicroSteps(rawSteps: Array<{ text: string; estimatedMinutes: number }>): MicroStep[] {
  return rawSteps
    .filter((s) => s.text && s.text.trim().length > 0)
    .map((s) => ({
      id: createMicroStepId(),
      text: s.text.trim(),
      estimatedMinutes: Math.max(1, Math.min(30, Math.round(Number(s.estimatedMinutes) || 3))),
      completed: false
    }));
}
