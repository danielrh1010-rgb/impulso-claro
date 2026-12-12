import { getLocalDateIso, MOOD_META } from '../data/defaults.js';
import type {
  AiTone,
  AppState,
  GeminiConnectionStatus,
  GeminiModelId,
  GeminiSettings,
  MoodType,
  ParsedCaptureTask,
  RoutingLogEntry,
  RoutingTaskType,
  Task,
  TimeSlot
} from '../types.js';
import {
  compassionateReplanLocal,
  generateLocalMicroSteps,
  parseNaturalLanguageCapture,
  pickLocalFortune
} from './localNlp.js';

export function getConfiguredApiBase(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function shouldUseBackendApi(): boolean {
  if (getConfiguredApiBase()) return true;
  if (isCapacitorNative()) return false;
  if (typeof window === 'undefined') return true;
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

export interface GeminiModelInfo {
  id: GeminiModelId;
  label: string;
  tier: 'Ultrarrápido' | 'Equilibrado' | 'Razonamiento Avanzado';
  speedNote: string;
  costNote: string;
  bestFor: string;
}

export const GEMINI_MODELS: GeminiModelInfo[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    tier: 'Ultrarrápido',
    speedNote: 'Latencia mínima',
    costNote: 'Costo mínimo',
    bestFor: 'Captura rápida de frases cortas y galleta de la fortuna diaria.'
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    tier: 'Ultrarrápido',
    speedNote: 'Alta frecuencia',
    costNote: 'Muy económico',
    bestFor: 'Clasificación rápida y respuestas ligeras.'
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tier: 'Equilibrado',
    speedNote: 'Rápido y preciso',
    costNote: 'Balanceado',
    bestFor: 'División en micro-pasos, audio a plan y reorganización compasiva.'
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tier: 'Razonamiento Avanzado',
    speedNote: 'Profundo y ágil',
    costNote: 'Nivel superior',
    bestFor: 'Desbloqueo profundo de proyectos grandes o tareas paralizantes.'
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    tier: 'Razonamiento Avanzado',
    speedNote: 'Máxima profundidad',
    costNote: 'Premium',
    bestFor: 'Planificación estratégica extensa o metas complejas de varias semanas.'
  }
];

export const TASK_TYPE_LABELS: Record<RoutingTaskType, { title: string; subtitle: string }> = {
  quick_capture: {
    title: 'Captura rápida (texto)',
    subtitle: 'Separa ideas sueltas en tareas, fechas y horarios.'
  },
  voice_audio_plan: {
    title: 'Voz / audio a plan',
    subtitle: 'Convierte clips de voz o dictado largo en plan accionable.'
  },
  micro_steps: {
    title: 'Dividir en micro-pasos',
    subtitle: 'Convierte tareas pesadas en pasos de 2 a 10 min.'
  },
  deep_unblock: {
    title: 'Desbloqueo profundo ("Aún más pequeño")',
    subtitle: 'Rompe un paso paralizante en gestos físicos mínimos.'
  },
  daily_fortune: {
    title: 'Galleta de la fortuna diaria',
    subtitle: 'Mensaje breve con humor, calma o impulso según tu ánimo.'
  },
  compassionate_replan: {
    title: 'Reorganización compasiva del día',
    subtitle: 'Ajusta el orden y horario de tus tareas según tu energía.'
  }
};

export function selectModelForTask(
  taskType: RoutingTaskType,
  settings: GeminiSettings,
  complexityHint = ''
): { model: GeminiModelId; reason: string; thinkingLevel?: 'low' | 'medium' } {
  if (settings.routingMode === 'eco') {
    return {
      model: 'gemini-3.5-flash-lite',
      reason: 'Modo Ahorro: siempre Flash-Lite para menor latencia y cuota.'
    };
  }

  if (settings.routingMode === 'power') {
    const model: GeminiModelId = taskType === 'deep_unblock' ? 'gemini-4-neon' : 'gemini-4-hydrogen';
    return {
      model,
      reason: 'Máxima Precisión: enrutado a familia Gemini 4.',
      thinkingLevel: taskType === 'deep_unblock' ? 'medium' : 'low'
    };
  }

  if (settings.routingMode === 'custom') {
    const chosen = settings.customModels[taskType] ?? 'gemini-4-hydrogen';
    const isG4 = chosen.startsWith('gemini-4-');
    return {
      model: chosen,
      reason: `Personalizado: ${chosen} asignado a ${TASK_TYPE_LABELS[taskType].title}.`,
      thinkingLevel: isG4 ? (taskType === 'deep_unblock' ? 'medium' : 'low') : undefined
    };
  }

  // Automático inteligente
  const len = complexityHint.trim().length;
  switch (taskType) {
    case 'daily_fortune':
      return {
        model: 'gemini-3.5-flash-lite',
        reason: 'Auto: mensaje breve -> Gemini 3.5 Flash-Lite.'
      };
    case 'quick_capture':
      if (len > 150 || /proyecto|plan|semana|varias|agobia|bloqueo|desglos/i.test(complexityHint)) {
        return {
          model: 'gemini-4-hydrogen',
          reason: 'Auto: volcado largo/complejo -> Gemini 4 Hydrogen.',
          thinkingLevel: 'low'
        };
      }
      return {
        model: 'gemini-3.5-flash-lite',
        reason: 'Auto: captura ágil -> Gemini 3.5 Flash-Lite.'
      };
    case 'micro_steps':
      if (len > 110 || /tesis|proyecto|informe|presentaci|mudanza|impuesto|largo/i.test(complexityHint)) {
        return {
          model: 'gemini-4-neon',
          reason: 'Auto: tarea compleja -> Gemini 4 Neon.',
          thinkingLevel: 'low'
        };
      }
      return {
        model: 'gemini-4-hydrogen',
        reason: 'Auto: desglose equilibrado -> Gemini 4 Hydrogen.',
        thinkingLevel: 'low'
      };
    case 'deep_unblock':
      return {
        model: 'gemini-4-neon',
        reason: 'Auto: desbloqueo profundo -> Gemini 4 Neon.',
        thinkingLevel: 'medium'
      };
    case 'voice_audio_plan':
    case 'compassionate_replan':
    default:
      return {
        model: 'gemini-4-hydrogen',
        reason: 'Auto: análisis multimodal/agenda -> Gemini 4 Hydrogen.',
        thinkingLevel: 'low'
      };
  }
}

export function classifyHttpOrNetworkStatus(
  httpStatus: number | undefined,
  rawMessage: string
): { status: GeminiConnectionStatus; message: string; hint: string } {
  const lower = rawMessage.toLowerCase();

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthenticated') ||
    lower.includes('permission_denied') ||
    (httpStatus === 400 && lower.includes('key'))
  ) {
    return {
      status: 'invalid_key',
      message: 'Clave inválida o sin permisos en Google AI Studio.',
      hint: 'Revisa que la API Key no tenga espacios y esté activa en aistudio.google.com.'
    };
  }

  if (
    httpStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 'quota_exceeded',
      message: 'Sin cuota disponible o límite temporal alcanzado.',
      hint: 'Espera unos instantes o cambia a Modo Ahorro (Flash-Lite).'
    };
  }

  return {
    status: 'network_error',
    message: rawMessage || 'Error de red al conectar con Gemini.',
    hint: 'Verifica tu conexión a internet. La app sigue funcionando offline.'
  };
}

export async function testGeminiApiConnection(apiKey: string): Promise<{
  status: GeminiConnectionStatus;
  latencyMs: number;
  model: GeminiModelId;
  message: string;
  hint?: string;
}> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    return {
      status: 'unconfigured',
      latencyMs: 0,
      model: 'gemini-3.5-flash-lite',
      message: 'Sin API Key configurada.',
      hint: 'Ingresa tu clave de Google AI Studio para probar la conexión.'
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      status: 'network_error',
      latencyMs: 0,
      model: 'gemini-3.5-flash-lite',
      message: 'Estás sin conexión a internet.',
      hint: 'Conéctate a la red para verificar tu API Key.'
    };
  }

  const apiBase = getConfiguredApiBase();
  if (shouldUseBackendApi()) {
    try {
      const resp = await fetch(`${apiBase}/api/gemini/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gemini-Api-Key': cleaned
        }
      });
      if (resp.ok) {
        return (await resp.json()) as {
          status: GeminiConnectionStatus;
          latencyMs: number;
          model: GeminiModelId;
          message: string;
          hint?: string;
        };
      }
    } catch {
      // Fall through to direct browser/mobile REST probe
    }
  }

  const startedAt = Date.now();
  const model: GeminiModelId = 'gemini-3.5-flash-lite';
  try {
    const direct = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cleaned
      },
      body: JSON.stringify({
        model,
        input: 'Responde solo OK.',
        store: false,
        generation_config: { max_output_tokens: 16 }
      })
    });
    const latencyMs = Date.now() - startedAt;

    if (!direct.ok) {
      const errText = await direct.text().catch(() => '');
      const classified = classifyHttpOrNetworkStatus(direct.status, errText);
      return { ...classified, latencyMs, model };
    }

    return {
      status: 'connected',
      latencyMs,
      model,
      message: `Conectada directamente con ${model} (${latencyMs} ms).`,
      hint: 'Conexión lista para enrutamiento inteligente.'
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const classified = classifyHttpOrNetworkStatus(
      undefined,
      err instanceof Error ? err.message : 'Error de red'
    );
    return { ...classified, latencyMs, model };
  }
}

const DIRECT_TONE_GUIDE: Record<AiTone, string> = {
  motivador:
    'Tono Motivador: cálido, alentador, cercano, celebra avances pequeños sin toxicidad positiva ni presión.',
  humoristico:
    'Tono Humorístico: cómplice, simpático y ligero, quita dramatismo a la procrastinación con humor amable en español.',
  directo:
    'Tono Directo / Neutro: claro, breve, concreto, sin rodeos ni adornos innecesarios.',
  calmado:
    'Tono Calmado / Anti-estrés: pausado, tranquilizador, cero culpa, baja el ruido mental.'
};

export function extractInteractionOutputText(interaction: {
  output_text?: unknown;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text.trim();
  }
  const chunks: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content) {
        if (item.type === 'text' && typeof item.text === 'string') {
          chunks.push(item.text);
        }
      }
    }
  }
  return chunks.join('\n').trim();
}

export function buildDirectPromptAndSchema(payload: Record<string, unknown>): {
  systemInstruction: string;
  input: unknown;
  schema: Record<string, unknown>;
} {
  const tone = (payload.tone as AiTone) ?? 'motivador';
  const toneGuide = DIRECT_TONE_GUIDE[tone] ?? DIRECT_TONE_GUIDE.motivador;
  const taskType = payload.taskType as RoutingTaskType;
  const todayIso = String(payload.todayIso || getLocalDateIso(0));
  const categories = (payload.categories as Array<{ id: string; name: string }> | undefined) ?? [];
  const categoriesList = categories.map((c) => `${c.id} (${c.name})`).join(', ');

  if (taskType === 'quick_capture' || taskType === 'voice_audio_plan') {
    const schema = {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              categoryId: { type: 'string' },
              scheduledDate: { type: 'string' },
              timeSlot: { type: 'string', enum: ['mañana', 'tarde', 'noche', 'sin_hora'] },
              scheduledTime: { type: 'string' },
              estimatedMinutes: { type: 'integer' },
              energy: { type: 'string', enum: ['suave', 'media', 'alta'] },
              microSteps: { type: 'array', items: { type: 'string' } }
            },
            required: ['title', 'categoryId', 'scheduledDate', 'timeSlot', 'estimatedMinutes', 'energy']
          }
        },
        coachNote: { type: 'string' }
      },
      required: ['tasks', 'coachNote']
    };

    const systemInstruction = `Eres ImpulsoClaro, un asistente experto en productividad gentil para mentes con TDAH.
${toneGuide}
Fecha de hoy: ${todayIso}.
Categorías disponibles (usa exactamente uno de estos categoryId): ${categoriesList || 'cat-enfoque'}.
Separa el pensamiento del usuario en tareas claras, accionables y realistas en español. Estima duraciones cortas (5 a 35 min). Responde solo JSON válido según el esquema.`;

    const inputText = String(payload.inputText || '');
    const audio = payload.audio as { data?: string; mime_type?: string } | undefined;
    const promptText =
      taskType === 'voice_audio_plan'
        ? `Escucha este audio de captura rápida en español (y texto adicional si existe: "${inputText}") y conviértelo en tareas organizadas sin fricción.`
        : `Texto capturado por el usuario: "${inputText}"`;

    const input =
      taskType === 'voice_audio_plan' && audio?.data
        ? [
            { type: 'text', text: promptText },
            { type: 'audio', data: audio.data, mime_type: audio.mime_type || 'audio/webm' }
          ]
        : promptText;

    return { systemInstruction, input, schema };
  }

  if (taskType === 'micro_steps' || taskType === 'deep_unblock') {
    const targetStep = payload.targetStep ? String(payload.targetStep) : '';
    const schema = {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              estimatedMinutes: { type: 'integer' }
            },
            required: ['text', 'estimatedMinutes']
          }
        },
        encouragement: { type: 'string' }
      },
      required: ['steps', 'encouragement']
    };

    const systemInstruction = `Eres ImpulsoClaro, especialista en desbloqueo anti-fricción para TDAH.
${toneGuide}
Regla de oro: el primer paso debe ser ridículamente fácil (1 a 3 minutos, físico y observable). Máximo ${targetStep ? '2 a 3' : '4 a 5'} pasos en español.`;

    const input = targetStep
      ? `Tarea principal: "${String(payload.taskTitle || '')}". Paso bloqueado: "${targetStep}". Divídelo en 2 o 3 acciones aún más diminutas de 1 a 3 minutos.`
      : `Tarea a desglosar: "${String(payload.taskTitle || '')}". Notas: "${String(payload.taskNotes || 'ninguna')}". Ánimo: "${String(payload.moodLabel || 'neutral')}" (energía ${String(payload.energyLevel ?? 3)}/5).`;

    return { systemInstruction, input, schema };
  }

  if (taskType === 'daily_fortune') {
    const schema = {
      type: 'object',
      properties: {
        message: { type: 'string' },
        challenge: { type: 'string' }
      },
      required: ['message', 'challenge']
    };
    const systemInstruction = `Eres ImpulsoClaro creando el mensaje diario de una "galleta de la fortuna" para TDAH.
${toneGuide}
Mensaje de 1-2 frases memorables + micro-reto opcional de menos de 2 minutos en español.`;
    const input = `Fecha: ${todayIso}. Estado de ánimo actual: ${String(payload.moodLabel || 'neutral')} (energía ${String(payload.energyLevel ?? 3)}/5).`;
    return { systemInstruction, input, schema };
  }

  const schema = {
    type: 'object',
    properties: {
      reorderedIds: { type: 'array', items: { type: 'string' } },
      slotUpdates: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            timeSlot: { type: 'string', enum: ['mañana', 'tarde', 'noche', 'sin_hora'] }
          },
          required: ['id', 'timeSlot']
        }
      },
      coachMessage: { type: 'string' }
    },
    required: ['reorderedIds', 'slotUpdates', 'coachMessage']
  };
  const systemInstruction = `Eres ImpulsoClaro ayudando a reorganizar el día con compasión y cero culpa para TDAH.
${toneGuide}`;
  const input = `Ánimo: ${String(payload.moodLabel || 'neutral')} (energía ${String(payload.energyLevel ?? 3)}/5). Tareas: ${JSON.stringify(payload.tasksSummary ?? [])}`;
  return { systemInstruction, input, schema };
}

async function callBackendOrDirectRoute(
  apiKey: string,
  payload: Record<string, unknown>,
  plan: { model: GeminiModelId; reason: string; thinkingLevel?: 'low' | 'medium' }
): Promise<{
  ok: boolean;
  data?: unknown;
  errorStatus?: GeminiConnectionStatus;
  errorMessage?: string;
  telemetry?: {
    taskType: RoutingTaskType;
    requestedModel: GeminiModelId;
    modelUsed: GeminiModelId;
    fallbackApplied: boolean;
    latencyMs: number;
    totalTokens?: number;
    reason: string;
  };
}> {
  const apiBase = getConfiguredApiBase();
  if (shouldUseBackendApi()) {
    try {
      const resp = await fetch(`${apiBase}/api/gemini/route`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gemini-Api-Key': apiKey
        },
        body: JSON.stringify(payload)
      });
      if (resp.ok) {
        return await resp.json();
      }
    } catch {
      // Fall through to direct REST when running standalone / mobile
    }
  }

  const startedAt = Date.now();
  const taskType = payload.taskType as RoutingTaskType;
  const allowFallback = Boolean(payload.allowFallback);
  const { systemInstruction, input, schema } = buildDirectPromptAndSchema(payload);

  const candidates: GeminiModelId[] = [plan.model];
  if (allowFallback) {
    if (plan.model !== 'gemini-4-hydrogen') candidates.push('gemini-4-hydrogen');
    if (plan.model !== 'gemini-3.5-flash-lite') candidates.push('gemini-3.5-flash-lite');
  }

  let lastStatus: GeminiConnectionStatus = 'network_error';
  let lastMessage = 'No se pudo conectar con Gemini API.';
  let fallbackApplied = false;

  for (let i = 0; i < candidates.length; i++) {
    const candidateModel = candidates[i];
    if (i > 0) fallbackApplied = true;
    try {
      const generationConfig: Record<string, unknown> = { max_output_tokens: 1600 };
      if (candidateModel.startsWith('gemini-4-') && plan.thinkingLevel) {
        generationConfig.thinking_level = plan.thinkingLevel;
      }

      const resp = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim()
        },
        body: JSON.stringify({
          model: candidateModel,
          system_instruction: systemInstruction,
          input,
          store: false,
          generation_config: generationConfig,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema
          }
        })
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        const classified = classifyHttpOrNetworkStatus(resp.status, errText);
        lastStatus = classified.status;
        lastMessage = classified.message;
        if (classified.status === 'invalid_key') break;
        continue;
      }

      const interaction = (await resp.json()) as {
        output_text?: unknown;
        steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        usage?: { total_tokens?: number };
      };
      const outText = extractInteractionOutputText(interaction);
      const parsed = JSON.parse(outText);
      const latencyMs = Date.now() - startedAt;

      return {
        ok: true,
        data: parsed,
        telemetry: {
          taskType,
          requestedModel: plan.model,
          modelUsed: candidateModel,
          fallbackApplied,
          latencyMs,
          totalTokens: interaction.usage?.total_tokens,
          reason: fallbackApplied
            ? `${plan.reason} → respaldo directo en ${candidateModel}`
            : `${plan.reason} (directo)`
        }
      };
    } catch (err) {
      const classified = classifyHttpOrNetworkStatus(
        undefined,
        err instanceof Error ? err.message : 'Error de red'
      );
      lastStatus = classified.status;
      lastMessage = classified.message;
    }
  }

  return {
    ok: false,
    errorStatus: lastStatus,
    errorMessage: lastMessage
  };
}

function makeLogEntry(partial: Omit<RoutingLogEntry, 'id' | 'timestamp'>): RoutingLogEntry {
  return {
    id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    ...partial
  };
}

export async function runSmartCapture(
  rawText: string,
  state: AppState,
  apiKey: string,
  audioClip?: { data: string; mime_type: string }
): Promise<{
  tasks: ParsedCaptureTask[];
  coachNote: string;
  log: RoutingLogEntry;
  warning?: string;
}> {
  const todayIso = getLocalDateIso(0);
  const taskType: RoutingTaskType = audioClip ? 'voice_audio_plan' : 'quick_capture';
  const plan = selectModelForTask(taskType, state.gemini, rawText);
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;

  if (apiKey.trim() && isOnline) {
    const started = Date.now();
    const res = await callBackendOrDirectRoute(
      apiKey.trim(),
      {
        taskType,
        routingMode: state.gemini.routingMode,
        customModels: state.gemini.customModels,
        tone: state.preferences.tone,
        allowFallback: state.gemini.allowFallback,
        todayIso,
        categories: state.categories.map((c) => ({ id: c.id, name: c.name })),
        inputText: rawText,
        audio: audioClip
      },
      plan
    );

    const data = res.data as { tasks?: ParsedCaptureTask[]; coachNote?: string } | undefined;
    if (res.ok && data && Array.isArray(data.tasks) && data.tasks.length > 0) {
      const validCats = new Set(state.categories.map((c) => c.id));
      const normalizedTasks = data.tasks.map((t) => ({
        title: String(t.title || '').trim(),
        categoryId: validCats.has(t.categoryId) ? t.categoryId : state.categories[0].id,
        scheduledDate: /^\d{4}-\d{2}-\d{2}$/.test(String(t.scheduledDate || ''))
          ? t.scheduledDate
          : todayIso,
        timeSlot: (['mañana', 'tarde', 'noche', 'sin_hora'].includes(t.timeSlot)
          ? t.timeSlot
          : 'sin_hora') as TimeSlot,
        scheduledTime: t.scheduledTime ? String(t.scheduledTime).slice(0, 5) : undefined,
        estimatedMinutes: Math.max(2, Math.min(90, Number(t.estimatedMinutes) || 15)),
        energy: (['suave', 'media', 'alta'].includes(t.energy) ? t.energy : 'media') as
          | 'suave'
          | 'media'
          | 'alta',
        microSteps: Array.isArray(t.microSteps) ? t.microSteps.map(String).filter(Boolean) : undefined
      }));

      return {
        tasks: normalizedTasks,
        coachNote: data.coachNote || 'Ideas convertidas en pasos accionables.',
        log: makeLogEntry({
          taskType,
          requestedModel: res.telemetry?.requestedModel ?? plan.model,
          modelUsed: res.telemetry?.modelUsed ?? plan.model,
          source: 'gemini',
          fallbackApplied: Boolean(res.telemetry?.fallbackApplied),
          latencyMs: res.telemetry?.latencyMs ?? Date.now() - started,
          totalTokens: res.telemetry?.totalTokens,
          reason: res.telemetry?.reason ?? plan.reason
        })
      };
    }

    // Local fallback after API error
    const localTasks = parseNaturalLanguageCapture(rawText, state.categories, todayIso);
    return {
      tasks: localTasks,
      coachNote: 'Procesado con motor local sin conexión de IA.',
      warning: res.errorMessage || 'No se pudo usar Gemini; se aplicó el motor local.',
      log: makeLogEntry({
        taskType,
        requestedModel: plan.model,
        modelUsed: 'local-engine',
        source: 'local',
        fallbackApplied: true,
        latencyMs: Date.now() - started,
        reason: `Respaldo local (${res.errorStatus ?? 'sin respuesta Gemini'})`
      })
    };
  }

  const localTasks = parseNaturalLanguageCapture(rawText, state.categories, todayIso);
  return {
    tasks: localTasks,
    coachNote: !isOnline
      ? 'Modo sin conexión: tareas separadas al instante con el motor local.'
      : 'Motor local instantáneo (conecta tu API Key en Ajustes para IA avanzada).',
    log: makeLogEntry({
      taskType,
      requestedModel: plan.model,
      modelUsed: 'local-engine',
      source: 'local',
      fallbackApplied: false,
      latencyMs: 2,
      reason: !isOnline ? 'Sin conexión a internet -> motor local' : 'Sin API Key -> motor local'
    })
  };
}

export async function runSmartMicroSteps(
  task: Task,
  state: AppState,
  apiKey: string,
  targetSubStep?: string
): Promise<{
  steps: Array<{ text: string; estimatedMinutes: number }>;
  encouragement: string;
  log: RoutingLogEntry;
  warning?: string;
}> {
  const taskType: RoutingTaskType = targetSubStep ? 'deep_unblock' : 'micro_steps';
  const plan = selectModelForTask(taskType, state.gemini, `${task.title} ${targetSubStep ?? ''}`);
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const todayMood = state.moods.find((m) => m.date === getLocalDateIso(0));
  const moodLabel = todayMood ? MOOD_META[todayMood.mood].label : 'Normal';

  if (apiKey.trim() && isOnline) {
    const started = Date.now();
    const res = await callBackendOrDirectRoute(
      apiKey.trim(),
      {
        taskType,
        routingMode: state.gemini.routingMode,
        customModels: state.gemini.customModels,
        tone: state.preferences.tone,
        allowFallback: state.gemini.allowFallback,
        todayIso: getLocalDateIso(0),
        taskTitle: task.title,
        taskNotes: task.notes,
        targetStep: targetSubStep,
        moodLabel,
        energyLevel: todayMood?.energy ?? 3
      },
      plan
    );

    const data = res.data as
      | { steps?: Array<{ text: string; estimatedMinutes: number }>; encouragement?: string }
      | undefined;

    if (res.ok && data && Array.isArray(data.steps) && data.steps.length > 0) {
      return {
        steps: data.steps.map((s) => ({
          text: String(s.text),
          estimatedMinutes: Math.max(1, Math.min(20, Number(s.estimatedMinutes) || 3))
        })),
        encouragement: data.encouragement || 'Primer paso listo para arrancar sin fricción.',
        log: makeLogEntry({
          taskType,
          requestedModel: res.telemetry?.requestedModel ?? plan.model,
          modelUsed: res.telemetry?.modelUsed ?? plan.model,
          source: 'gemini',
          fallbackApplied: Boolean(res.telemetry?.fallbackApplied),
          latencyMs: res.telemetry?.latencyMs ?? Date.now() - started,
          totalTokens: res.telemetry?.totalTokens,
          reason: res.telemetry?.reason ?? plan.reason
        })
      };
    }

    const local = generateLocalMicroSteps(task.title, state.preferences.tone, targetSubStep);
    return {
      ...local,
      warning: res.errorMessage,
      log: makeLogEntry({
        taskType,
        requestedModel: plan.model,
        modelUsed: 'local-engine',
        source: 'local',
        fallbackApplied: true,
        latencyMs: Date.now() - started,
        reason: `Respaldo local tras fallo en ${plan.model}`
      })
    };
  }

  const local = generateLocalMicroSteps(task.title, state.preferences.tone, targetSubStep);
  return {
    ...local,
    log: makeLogEntry({
      taskType,
      requestedModel: plan.model,
      modelUsed: 'local-engine',
      source: 'local',
      fallbackApplied: false,
      latencyMs: 2,
      reason: !isOnline ? 'Offline -> desglose local' : 'Sin API Key -> desglose local'
    })
  };
}

export async function runSmartFortune(
  state: AppState,
  apiKey: string,
  currentMood?: MoodType
): Promise<{
  message: string;
  challenge: string;
  source: 'gemini' | 'local';
  tone: AiTone;
  log: RoutingLogEntry;
}> {
  const tone = state.preferences.tone;
  const plan = selectModelForTask('daily_fortune', state.gemini, '');
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const todayMood = state.moods.find((m) => m.date === getLocalDateIso(0));
  const moodToUse = currentMood ?? todayMood?.mood;

  if (apiKey.trim() && isOnline) {
    const started = Date.now();
    const res = await callBackendOrDirectRoute(
      apiKey.trim(),
      {
        taskType: 'daily_fortune',
        routingMode: state.gemini.routingMode,
        customModels: state.gemini.customModels,
        tone,
        allowFallback: state.gemini.allowFallback,
        todayIso: getLocalDateIso(0),
        moodLabel: moodToUse ? MOOD_META[moodToUse].label : 'Normal',
        energyLevel: todayMood?.energy ?? 3
      },
      plan
    );
    const data = res.data as { message?: string; challenge?: string } | undefined;
    if (res.ok && data?.message) {
      return {
        message: data.message,
        challenge: data.challenge || 'Dedica 60 segundos a un paso mínimo.',
        source: 'gemini',
        tone,
        log: makeLogEntry({
          taskType: 'daily_fortune',
          requestedModel: res.telemetry?.requestedModel ?? plan.model,
          modelUsed: res.telemetry?.modelUsed ?? plan.model,
          source: 'gemini',
          fallbackApplied: Boolean(res.telemetry?.fallbackApplied),
          latencyMs: res.telemetry?.latencyMs ?? Date.now() - started,
          totalTokens: res.telemetry?.totalTokens,
          reason: res.telemetry?.reason ?? plan.reason
        })
      };
    }
  }

  const usedMsgs = state.fortunes.slice(-8).map((f) => f.message);
  const picked = pickLocalFortune(tone, moodToUse, usedMsgs);
  return {
    message: picked.message,
    challenge: picked.challenge,
    source: 'local',
    tone,
    log: makeLogEntry({
      taskType: 'daily_fortune',
      requestedModel: plan.model,
      modelUsed: 'local-engine',
      source: 'local',
      fallbackApplied: false,
      latencyMs: 1,
      reason: !isOnline ? 'Offline -> banco local de galletas' : 'Motor local -> galleta diaria'
    })
  };
}

export async function runSmartReplan(
  todayTasks: Task[],
  state: AppState,
  apiKey: string
): Promise<{
  reorderedIds: string[];
  slotUpdates: Array<{ id: string; timeSlot: TimeSlot }>;
  coachMessage: string;
  log: RoutingLogEntry;
}> {
  const plan = selectModelForTask('compassionate_replan', state.gemini, '');
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const todayMood = state.moods.find((m) => m.date === getLocalDateIso(0));

  if (apiKey.trim() && isOnline && todayTasks.length > 0) {
    const started = Date.now();
    const res = await callBackendOrDirectRoute(
      apiKey.trim(),
      {
        taskType: 'compassionate_replan',
        routingMode: state.gemini.routingMode,
        customModels: state.gemini.customModels,
        tone: state.preferences.tone,
        allowFallback: state.gemini.allowFallback,
        todayIso: getLocalDateIso(0),
        moodLabel: todayMood ? MOOD_META[todayMood.mood].label : 'Normal',
        energyLevel: todayMood?.energy ?? 3,
        tasksSummary: todayTasks.map((t) => ({
          id: t.id,
          title: t.title,
          estimatedMinutes: t.estimatedMinutes,
          energy: t.energy,
          timeSlot: t.timeSlot,
          completed: t.completed
        }))
      },
      plan
    );
    const data = res.data as
      | {
          reorderedIds?: string[];
          slotUpdates?: Array<{ id: string; timeSlot: TimeSlot }>;
          coachMessage?: string;
        }
      | undefined;

    if (res.ok && data && Array.isArray(data.reorderedIds)) {
      return {
        reorderedIds: data.reorderedIds,
        slotUpdates: Array.isArray(data.slotUpdates) ? data.slotUpdates : [],
        coachMessage: data.coachMessage || 'Agenda ajustada con suavidad.',
        log: makeLogEntry({
          taskType: 'compassionate_replan',
          requestedModel: res.telemetry?.requestedModel ?? plan.model,
          modelUsed: res.telemetry?.modelUsed ?? plan.model,
          source: 'gemini',
          fallbackApplied: Boolean(res.telemetry?.fallbackApplied),
          latencyMs: res.telemetry?.latencyMs ?? Date.now() - started,
          totalTokens: res.telemetry?.totalTokens,
          reason: res.telemetry?.reason ?? plan.reason
        })
      };
    }
  }

  const local = compassionateReplanLocal(todayTasks, todayMood?.mood, state.preferences.tone);
  return {
    ...local,
    log: makeLogEntry({
      taskType: 'compassionate_replan',
      requestedModel: plan.model,
      modelUsed: 'local-engine',
      source: 'local',
      fallbackApplied: false,
      latencyMs: 2,
      reason: 'Replanificación local según energía y duración'
    })
  };
}
