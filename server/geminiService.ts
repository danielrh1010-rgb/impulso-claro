import { GoogleGenAI, type Interactions } from '@google/genai';
import type {
  AiTone,
  EnergyLevel,
  GeminiConnectionStatus,
  GeminiModelId,
  RoutingMode,
  RoutingTaskType,
  TimeSlot
} from '../src/types.js';

export interface ConnectionTestResult {
  status: GeminiConnectionStatus;
  latencyMs: number;
  model: GeminiModelId;
  message: string;
  hint?: string;
}

export interface RouteRequestPayload {
  taskType: RoutingTaskType;
  routingMode: RoutingMode;
  customModels?: Partial<Record<RoutingTaskType, GeminiModelId>>;
  tone: AiTone;
  allowFallback: boolean;
  todayIso: string;
  categories?: Array<{ id: string; name: string }>;
  inputText?: string;
  taskTitle?: string;
  taskNotes?: string;
  existingSteps?: string[];
  targetStep?: string;
  moodLabel?: string;
  energyLevel?: number;
  tasksSummary?: Array<{
    id: string;
    title: string;
    estimatedMinutes: number;
    energy: EnergyLevel;
    timeSlot: TimeSlot;
    completed: boolean;
  }>;
  audio?: {
    data: string;
    mime_type: string;
  };
}

export interface RouteExecutionResult {
  ok: boolean;
  data?: unknown;
  errorStatus?: GeminiConnectionStatus;
  errorMessage?: string;
  telemetry: {
    taskType: RoutingTaskType;
    requestedModel: GeminiModelId;
    modelUsed: GeminiModelId;
    fallbackApplied: boolean;
    latencyMs: number;
    totalTokens?: number;
    reason: string;
  };
}

const VALID_MODELS = new Set<GeminiModelId>([
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon'
]);

const TONE_INSTRUCTIONS: Record<AiTone, string> = {
  motivador:
    'Tono Motivador: cálido, alentador, cercano, celebra avances pequeños sin toxicidad positiva ni presión.',
  humoristico:
    'Tono Humorístico: cómplice, simpático y ligero, quita dramatismo a la procrastinación con humor amable en español.',
  directo:
    'Tono Directo / Neutro: claro, breve, concreto, sin rodeos ni adornos innecesarios.',
  calmado:
    'Tono Calmado / Anti-estrés: pausado, tranquilizador, cero culpa, baja el ruido mental.'
};

export function extractOutputText(interaction: Interactions.Interaction | { output_text?: string; steps?: Interactions.Step[] }): string {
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

export function classifyGeminiError(
  error: unknown,
  isConnectionProbe = false
): {
  status: GeminiConnectionStatus;
  message: string;
  hint: string;
} {
  const errObj = error as {
    status?: number;
    statusCode?: number;
    body?: unknown;
    httpMeta?: { response?: { status?: number } };
    code?: string;
    message?: string;
    cause?: { code?: string; message?: string };
  };
  const rawMessage = String(errObj?.message || errObj?.cause?.message || error || 'Error desconocido');
  const rawBody =
    typeof errObj?.body === 'string'
      ? errObj.body
      : errObj?.body
        ? JSON.stringify(errObj.body)
        : '';
  const combined = `${rawMessage} ${rawBody}`;
  const lower = combined.toLowerCase();
  const httpStatus =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
        ? errObj.statusCode
        : typeof errObj?.httpMeta?.response?.status === 'number'
          ? errObj.httpMeta.response.status
          : undefined;
  const errCode = String(errObj?.code || errObj?.cause?.code || '');

  if (
    httpStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return {
      status: 'quota_exceeded',
      message: 'Cuota agotada o límite de frecuencia alcanzado en tu API Key.',
      hint: 'Espera unos segundos, cambia a Modo Ahorro (gemini-3.5-flash-lite) o revisa tu cuota en Google AI Studio.'
    };
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthenticated') ||
    lower.includes('permission_denied') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    (httpStatus === 400 && (isConnectionProbe || lower.includes('key') || lower.includes('invalid_argument')))
  ) {
    return {
      status: 'invalid_key',
      message: 'Clave inválida o sin permisos activos en Google AI Studio.',
      hint: 'Verifica que copiaste la clave completa (suele empezar por AIza) y sin espacios extra.'
    };
  }

  if (
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('aborted') ||
    errCode === 'ENOTFOUND' ||
    errCode === 'ECONNREFUSED' ||
    errCode === 'ETIMEDOUT'
  ) {
    return {
      status: 'network_error',
      message: 'Error de red al intentar contactar con la API de Gemini.',
      hint: 'Comprueba tu conexión a internet. Mientras tanto, el motor local sigue disponible sin interrupciones.'
    };
  }

  return {
    status: 'network_error',
    message: `No se pudo completar la conexión (${rawMessage.slice(0, 140)}).`,
    hint: 'Intenta de nuevo o verifica el estado de tu clave en aistudio.google.com.'
  };
}

export function resolveBackendModel(payload: RouteRequestPayload): {
  model: GeminiModelId;
  reason: string;
  thinkingLevel?: 'low' | 'medium';
} {
  const { taskType, routingMode, customModels, inputText = '', taskTitle = '' } = payload;

  if (routingMode === 'eco') {
    return {
      model: 'gemini-3.5-flash-lite',
      reason: 'Modo Ahorro activo: prioriza velocidad y menor costo'
    };
  }

  if (routingMode === 'power') {
    const model: GeminiModelId = taskType === 'deep_unblock' ? 'gemini-4-neon' : 'gemini-4-hydrogen';
    return {
      model,
      reason: 'Máxima Precisión activa: prioriza razonamiento Gemini 4',
      thinkingLevel: taskType === 'deep_unblock' ? 'medium' : 'low'
    };
  }

  if (routingMode === 'custom' && customModels?.[taskType] && VALID_MODELS.has(customModels[taskType]!)) {
    const chosen = customModels[taskType]!;
    const isG4 = chosen.startsWith('gemini-4-');
    return {
      model: chosen,
      reason: `Regla personalizada para ${taskType}`,
      thinkingLevel: isG4 ? (taskType === 'deep_unblock' ? 'medium' : 'low') : undefined
    };
  }

  // Automático inteligente
  const combinedLength = `${inputText} ${taskTitle}`.trim().length;
  switch (taskType) {
    case 'daily_fortune':
      return {
        model: 'gemini-3.5-flash-lite',
        reason: 'Auto: mensaje breve diario -> Flash-Lite ultrarrápido'
      };
    case 'quick_capture':
      if (combinedLength > 150 || /proyecto|plan|semana|varias|desglos|agobia|bloqueo/i.test(inputText)) {
        return {
          model: 'gemini-4-hydrogen',
          reason: 'Auto: volcado largo o complejo -> Gemini 4 Hydrogen',
          thinkingLevel: 'low'
        };
      }
      return {
        model: 'gemini-3.5-flash-lite',
        reason: 'Auto: captura ágil corta -> Gemini 3.5 Flash-Lite'
      };
    case 'micro_steps':
      if (combinedLength > 110 || /tesis|proyecto|informe|presentaci|mudanza|impuesto|largo/i.test(taskTitle)) {
        return {
          model: 'gemini-4-neon',
          reason: 'Auto: tarea compleja/pesada -> Gemini 4 Neon',
          thinkingLevel: 'low'
        };
      }
      return {
        model: 'gemini-4-hydrogen',
        reason: 'Auto: desglose equilibrado -> Gemini 4 Hydrogen',
        thinkingLevel: 'low'
      };
    case 'deep_unblock':
      return {
        model: 'gemini-4-neon',
        reason: 'Auto: desbloqueo profundo -> Gemini 4 Neon',
        thinkingLevel: 'medium'
      };
    case 'compassionate_replan':
    case 'voice_audio_plan':
    default:
      return {
        model: 'gemini-4-hydrogen',
        reason: 'Auto: contexto multimodal / replanificación -> Gemini 4 Hydrogen',
        thinkingLevel: 'low'
      };
  }
}

function buildTaskPromptAndSchema(payload: RouteRequestPayload): {
  systemInstruction: string;
  input: NonNullable<Interactions.CreateModelInteractionParamsNonStreaming['input']>;
  schema: Record<string, unknown>;
} {
  const toneGuide = TONE_INSTRUCTIONS[payload.tone] ?? TONE_INSTRUCTIONS.motivador;
  const categoriesList = (payload.categories ?? [])
    .map((c) => `${c.id} (${c.name})`)
    .join(', ');

  if (payload.taskType === 'quick_capture' || payload.taskType === 'voice_audio_plan') {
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
              scheduledDate: { type: 'string', description: 'Formato YYYY-MM-DD' },
              timeSlot: { type: 'string', enum: ['mañana', 'tarde', 'noche', 'sin_hora'] },
              scheduledTime: { type: 'string', description: 'HH:mm o cadena vacía' },
              estimatedMinutes: { type: 'integer' },
              energy: { type: 'string', enum: ['suave', 'media', 'alta'] },
              microSteps: {
                type: 'array',
                items: { type: 'string' }
              }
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
Fecha de hoy: ${payload.todayIso}.
Categorías disponibles (usa exactamente uno de estos categoryId): ${categoriesList || 'cat-enfoque'}.
Separa el pensamiento del usuario en tareas claras, accionables y realistas en español. Estima duraciones cortas (5 a 35 min). Si una tarea suena grande o genera bloqueo, agrega 2 o 3 microSteps breves. Responde solo JSON válido según el esquema.`;

    const promptText =
      payload.taskType === 'voice_audio_plan'
        ? `Escucha este audio de captura rápida en español (y texto adicional si existe: "${payload.inputText ?? ''}") y conviértelo en tareas organizadas sin fricción.`
        : `Texto capturado por el usuario: "${payload.inputText ?? ''}"`;

    const input: NonNullable<Interactions.CreateModelInteractionParamsNonStreaming['input']> =
      payload.taskType === 'voice_audio_plan' && payload.audio?.data
        ? [
            { type: 'text', text: promptText },
            {
              type: 'audio',
              data: payload.audio.data,
              mime_type: payload.audio.mime_type || 'audio/webm'
            }
          ]
        : promptText;

    return { systemInstruction, input, schema };
  }

  if (payload.taskType === 'micro_steps' || payload.taskType === 'deep_unblock') {
    const isSubSplit = Boolean(payload.targetStep);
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
Regla de oro: el primer paso debe ser ridículamente fácil (1 a 3 minutos, físico y observable, cero ambigüedad). Nunca incluyas pasos gigantes. Máximo ${isSubSplit ? '2 a 3' : '4 a 5'} pasos en español.`;

    const input = isSubSplit
      ? `Tarea principal: "${payload.taskTitle ?? ''}".
El usuario sigue bloqueado en este paso concreto: "${payload.targetStep}".
Divídelo en 2 o 3 acciones aún más diminutas de 1 a 3 minutos.`
      : `Tarea a desglosar: "${payload.taskTitle ?? ''}".
Notas: "${payload.taskNotes ?? 'ninguna'}".
Ánimo actual: "${payload.moodLabel ?? 'neutral'}" (energía ${payload.energyLevel ?? 3}/5).
Divide en micro-pasos accionables de baja fricción (2 a 12 minutos cada uno).`;

    return { systemInstruction, input, schema };
  }

  if (payload.taskType === 'daily_fortune') {
    const schema = {
      type: 'object',
      properties: {
        message: { type: 'string' },
        challenge: { type: 'string' }
      },
      required: ['message', 'challenge']
    };

    const systemInstruction = `Eres ImpulsoClaro creando el mensaje diario de una "galleta de la fortuna" para una persona neurodivergente o con TDAH.
${toneGuide}
El mensaje principal (1-2 frases memorables) debe dar claridad emocional sin ser cursi ni culpabilizador. El "challenge" es un micro-reto opcional de menos de 2 minutos. Idioma: español.`;

    const input = `Fecha: ${payload.todayIso}. Estado de ánimo actual: ${payload.moodLabel ?? 'neutral'} (energía ${payload.energyLevel ?? 3}/5). Genera una galleta de la fortuna original.`;
    return { systemInstruction, input, schema };
  }

  // compassionate_replan
  const schema = {
    type: 'object',
    properties: {
      reorderedIds: {
        type: 'array',
        items: { type: 'string' }
      },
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
${toneGuide}
Si la energía es baja o el ánimo es saturado, prioriza tareas suaves/cortas primero para generar impulso y espacia las pesadas.`;

  const input = `Ánimo: ${payload.moodLabel ?? 'neutral'} (energía ${payload.energyLevel ?? 3}/5).
Tareas pendientes de hoy: ${JSON.stringify(payload.tasksSummary ?? [])}`;

  return { systemInstruction, input, schema };
}

export async function testGeminiConnection(apiKey: string): Promise<ConnectionTestResult> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    return {
      status: 'unconfigured',
      latencyMs: 0,
      model: 'gemini-3.5-flash-lite',
      message: 'No hay clave configurada.',
      hint: 'Pega tu API Key de Google AI Studio para habilitar el enrutamiento con Gemini.'
    };
  }

  const startedAt = Date.now();
  const model: GeminiModelId = 'gemini-3.5-flash-lite';

  try {
    const ai = new GoogleGenAI({ apiKey: cleanedKey });
    const interaction = await ai.interactions.create({
      model,
      input: 'Responde únicamente OK.',
      store: false,
      generation_config: {
        max_output_tokens: 16
      }
    });

    const text = extractOutputText(interaction);
    const latencyMs = Date.now() - startedAt;

    return {
      status: 'connected',
      latencyMs,
      model,
      message: `Conectada con ${model} (${latencyMs} ms).${text ? ` Respuesta: "${text.slice(0, 24)}"` : ''}`,
      hint: 'Listo para enrutamiento inteligente entre Flash-Lite y Gemini 4.'
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const classified = classifyGeminiError(error, true);
    return {
      status: classified.status,
      latencyMs,
      model,
      message: classified.message,
      hint: classified.hint
    };
  }
}

export async function executeRoutedTask(
  apiKey: string,
  payload: RouteRequestPayload
): Promise<RouteExecutionResult> {
  const cleanedKey = apiKey.trim();
  const resolved = resolveBackendModel(payload);
  const startedAt = Date.now();

  if (!cleanedKey) {
    return {
      ok: false,
      errorStatus: 'unconfigured',
      errorMessage: 'Falta Gemini API Key.',
      telemetry: {
        taskType: payload.taskType,
        requestedModel: resolved.model,
        modelUsed: resolved.model,
        fallbackApplied: false,
        latencyMs: 0,
        reason: resolved.reason
      }
    };
  }

  const ai = new GoogleGenAI({ apiKey: cleanedKey });
  const { systemInstruction, input, schema } = buildTaskPromptAndSchema(payload);

  const candidates: GeminiModelId[] = [resolved.model];
  if (payload.allowFallback) {
    if (resolved.model !== 'gemini-4-hydrogen') candidates.push('gemini-4-hydrogen');
    if (resolved.model !== 'gemini-3.5-flash-lite') candidates.push('gemini-3.5-flash-lite');
  }

  let lastError: unknown;
  let fallbackApplied = false;

  for (let i = 0; i < candidates.length; i++) {
    const candidateModel = candidates[i];
    if (i > 0) fallbackApplied = true;

    try {
      const generationConfig: Record<string, unknown> = {
        max_output_tokens: 1600
      };
      if (candidateModel.startsWith('gemini-4-') && resolved.thinkingLevel) {
        generationConfig.thinking_level = resolved.thinkingLevel;
      }

      const interaction = await ai.interactions.create({
        model: candidateModel,
        system_instruction: systemInstruction,
        input,
        store: false,
        generation_config: generationConfig as Interactions.GenerationConfig,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema
        }
      });

      const rawText = extractOutputText(interaction);
      const parsed = JSON.parse(rawText);
      const latencyMs = Date.now() - startedAt;
      const totalTokens = interaction.usage?.total_tokens;

      return {
        ok: true,
        data: parsed,
        telemetry: {
          taskType: payload.taskType,
          requestedModel: resolved.model,
          modelUsed: candidateModel,
          fallbackApplied,
          latencyMs,
          totalTokens,
          reason: fallbackApplied
            ? `${resolved.reason} → respaldo automático en ${candidateModel}`
            : resolved.reason
        }
      };
    } catch (error) {
      lastError = error;
      const classified = classifyGeminiError(error);
      // Do not retry other models if API key itself is invalid
      if (classified.status === 'invalid_key') {
        break;
      }
    }
  }

  const classified = classifyGeminiError(lastError);
  return {
    ok: false,
    errorStatus: classified.status,
    errorMessage: classified.message,
    telemetry: {
      taskType: payload.taskType,
      requestedModel: resolved.model,
      modelUsed: resolved.model,
      fallbackApplied,
      latencyMs: Date.now() - startedAt,
      reason: resolved.reason
    }
  };
}
