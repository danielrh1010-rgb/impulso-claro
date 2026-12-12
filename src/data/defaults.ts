import {
  AiTone,
  AppState,
  Category,
  FortuneEntry,
  FortuneTemplate,
  GeminiModelId,
  MoodEntry,
  MoodType,
  Routine,
  RoutingTaskType,
  Task
} from '../types.js';

export function getLocalDateIso(offsetDays = 0): string {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  now.setDate(now.getDate() + offsetDays);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-enfoque', name: 'Enfoque', color: '#2B6758', emoji: '🎯' },
  { id: 'cat-casa', name: 'Casa y Vida', color: '#C26946', emoji: '🏡' },
  { id: 'cat-bienestar', name: 'Bienestar', color: '#587E52', emoji: '🌿' },
  { id: 'cat-estudio', name: 'Estudio y Proyectos', color: '#3F6A8A', emoji: '📘' },
  { id: 'cat-recados', name: 'Recados', color: '#B07B2C', emoji: '🧾' }
];

export const DEFAULT_CUSTOM_MODELS: Record<RoutingTaskType, GeminiModelId> = {
  quick_capture: 'gemini-3.5-flash-lite',
  micro_steps: 'gemini-4-hydrogen',
  deep_unblock: 'gemini-4-neon',
  daily_fortune: 'gemini-3.5-flash-lite',
  compassionate_replan: 'gemini-4-hydrogen',
  voice_audio_plan: 'gemini-4-hydrogen'
};

export const TONE_LABELS: Record<
  AiTone,
  { name: string; subtitle: string; sample: string; badge: string }
> = {
  motivador: {
    name: 'Motivador',
    subtitle: 'Impulso cálido que celebra cada avance pequeño',
    sample: '¡Solo abre el documento y escribe 2 líneas! Con ese primer empujón ya rompiste la inercia.',
    badge: 'Impulso cálido'
  },
  humoristico: {
    name: 'Humorístico',
    subtitle: 'Complicidad ligera para quitarle drama a lo pendiente',
    sample: 'No vamos a escalar el Everest hoy: solo nos vamos a poner los calcetines. Paso 1 listo.',
    badge: 'Chispa ligera'
  },
  directo: {
    name: 'Directo / Neutro',
    subtitle: 'Cero adornos: pasos concretos y tiempos claros',
    sample: 'Paso 1: abrir archivo (2 min). Paso 2: listar 3 puntos clave (5 min). Empieza ahora.',
    badge: 'Claro y breve'
  },
  calmado: {
    name: 'Calmado / Anti-estrés',
    subtitle: 'Ritmo suave sin prisa ni presión cuando hay saturación',
    sample: 'Respira hondo. No tienes que terminarlo todo hoy; elige solo el paso más liviano.',
    badge: 'Modo calma'
  }
};

export const MOOD_META: Record<
  MoodType,
  { label: string; emoji: string; score: number; hint: string; color: string }
> = {
  radiante: {
    label: 'Con chispa',
    emoji: '☀️',
    score: 5,
    hint: 'Buen momento para aprovechar bloques de enfoque corto.',
    color: '#D4922A'
  },
  enfocado: {
    label: 'Enfocado',
    emoji: '🌿',
    score: 4,
    hint: 'Mente clara y estable. Ideal para avanzar paso a paso.',
    color: '#2B6758'
  },
  neutral: {
    label: 'Tranquilo',
    emoji: '🌤️',
    score: 3,
    hint: 'Ritmo parejo. Alterna una tarea breve con una pausa.',
    color: '#5B7C8D'
  },
  baja_bateria: {
    label: 'Baja batería',
    emoji: '🪫',
    score: 2,
    hint: 'Cuidemos tu energía: empieza por victorias de 2 minutos.',
    color: '#B57945'
  },
  saturado: {
    label: 'Saturado',
    emoji: '🌊',
    score: 1,
    hint: 'Activa Vista Ligera y elige un único micro-paso sin culpa.',
    color: '#B85C4D'
  }
};

export const FORTUNE_BANK: FortuneTemplate[] = [
  // Motivador
  {
    id: 'f-mot-1',
    tone: 'motivador',
    message: 'Un paso imperfecto hoy vale más que un plan brillante esperando el momento ideal.',
    challenge: 'Elige una tarea y dedica solo 90 segundos a abrir lo que necesitas.'
  },
  {
    id: 'f-mot-2',
    tone: 'motivador',
    message: 'Tu cerebro no está roto por necesitar pausas; trabaja en ráfagas de chispa, igual que un artista.',
    challenge: 'Bebe un vaso de agua y celebra una cosa que ya hiciste hoy.'
  },
  {
    id: 'f-mot-3',
    tone: 'motivador',
    message: 'Empezar mal también cuenta como empezar. El impulso aparece después de moverte, no antes.',
    challenge: 'Escribe la versión más fea o corta posible de lo que estás posponiendo.'
  },
  {
    id: 'f-mot-4',
    tone: 'motivador',
    message: 'Cada micro-paso completado le demuestra a tu mente que puedes confiar en tu ritmo.',
    challenge: 'Marca como listo un pendiente diminuto de menos de 3 minutos.'
  },
  {
    id: 'f-mot-5',
    tone: 'motivador',
    message: 'No tienes que resolver toda la semana esta tarde; solo el bloque que tienes enfrente.',
    challenge: 'Cierra dos pestañas del navegador que no estés usando ahora.'
  },
  {
    id: 'f-mot-6',
    tone: 'motivador',
    message: 'Tu valor no se mide en listas vacías, sino en volver a intentarlo con amabilidad.',
    challenge: 'Pon una canción que te guste mientras ordenas solo 3 objetos cerca de ti.'
  },
  {
    id: 'f-mot-7',
    tone: 'motivador',
    message: 'La fricción baja en cuanto conviertes una montaña difusa en una acción física concreta.',
    challenge: 'Divide tu tarea más pesada con el botón de micro-pasos.'
  },
  {
    id: 'f-mot-8',
    tone: 'motivador',
    message: 'Incluso en días lentos, sembrar una sola semilla mantiene vivo el hábito.',
    challenge: 'Anota una idea que ronde tu cabeza en la captura rápida para liberarla.'
  },

  // Humorístico
  {
    id: 'f-hum-1',
    tone: 'humoristico',
    message: 'Tu lista de tareas no es un contrato legal con el universo; puedes tachar o mover cosas sin ir a juicio.',
    challenge: 'Mueve sin culpa a mañana algo que claramente hoy no va a pasar.'
  },
  {
    id: 'f-hum-2',
    tone: 'humoristico',
    message: 'Si la tarea te mira feo, rómpela en pedazos tan pequeños que le dé vergüenza asustarte.',
    challenge: 'Haz un micro-paso de 2 minutos antes de que tu cerebro invente una misión secundaria.'
  },
  {
    id: 'f-hum-3',
    tone: 'humoristico',
    message: 'Recordatorio amistoso: abrir 14 pestañas de productividad no cuenta como descansar.',
    challenge: 'Estira los hombros 15 segundos mientras miras lejos de la pantalla.'
  },
  {
    id: 'f-hum-4',
    tone: 'humoristico',
    message: 'Hoy tu superpoder es empezar con ropa cómoda y expectativas realistas.',
    challenge: 'Toma agua. Sí, aunque hayas tomado café hace diez minutos.'
  },
  {
    id: 'f-hum-5',
    tone: 'humoristico',
    message: 'El perfeccionismo es solo procrastinación usando traje de gala.',
    challenge: 'Deja una tarea al 80% y declárala oficialmente suficiente.'
  },
  {
    id: 'f-hum-6',
    tone: 'humoristico',
    message: 'Tu yo del futuro te manda abrazos cada vez que dejas algo fácil preparado hoy.',
    challenge: 'Deja listo en un lugar visible lo primero que usarás mañana.'
  },
  {
    id: 'f-hum-7',
    tone: 'humoristico',
    message: 'No estás atrasado en la vida: solo estás cargando demasiadas cosas en la misma mochila mental.',
    challenge: 'Suelta una tarea vieja de tu bandeja si ya perdió sentido.'
  },
  {
    id: 'f-hum-8',
    tone: 'humoristico',
    message: 'Si no recuerdas por qué entraste a la cocina, respira: al menos caminaste 20 pasos.',
    challenge: 'Haz una pausa de 60 segundos sin mirar el teléfono.'
  },

  // Directo
  {
    id: 'f-dir-1',
    tone: 'directo',
    message: 'Claridad supera a intensidad: define un solo siguiente paso físico y ejecútalo 5 minutos.',
    challenge: 'Abre el Modo Un Solo Paso en la primera tarea pendiente.'
  },
  {
    id: 'f-dir-2',
    tone: 'directo',
    message: 'Tres tareas cerradas hoy valen más que doce tareas a medio empezar.',
    challenge: 'Activa Vista Ligera y oculta lo secundario hasta terminar una.'
  },
  {
    id: 'f-dir-3',
    tone: 'directo',
    message: 'Cuando todo parece urgente, el primer paso es elegir qué ignorar durante la próxima hora.',
    challenge: 'Pospón para mañana dos elementos de baja energía.'
  },
  {
    id: 'f-dir-4',
    tone: 'directo',
    message: 'Reduce el tamaño de entrada: si toma más de 10 minutos arrancar, el paso sigue siendo grande.',
    challenge: 'Usa "Hacerlo aún más pequeño" en una subtarea bloqueada.'
  },
  {
    id: 'f-dir-5',
    tone: 'directo',
    message: 'Externaliza la memoria: lo que queda por escrito deja de consumir atención de fondo.',
    challenge: 'Escribe en captura rápida los 2 pendientes que más ruido te hacen.'
  },
  {
    id: 'f-dir-6',
    tone: 'directo',
    message: 'Cambia de contexto con un corte limpio: cierra una tarea antes de abrir la siguiente.',
    challenge: 'Revisa tu bloque de la tarde y elimina solapamientos.'
  },
  {
    id: 'f-dir-7',
    tone: 'directo',
    message: 'La constancia flexible vence a las rachas rígidas: retomar hoy cuenta completo.',
    challenge: 'Marca una rutina sencilla aunque ayer no la hayas hecho.'
  },
  {
    id: 'f-dir-8',
    tone: 'directo',
    message: 'Trabaja con tu energía actual, no con la energía ideal que imaginaste ayer.',
    challenge: 'Registra tu nivel de energía real para ajustar la agenda.'
  },

  // Calmado
  {
    id: 'f-cal-1',
    tone: 'calmado',
    message: 'Nada se rompe si bajas el ritmo un poco hoy. Tu calma también sostiene lo que importa.',
    challenge: 'Inhala en 4 tiempos y exhala largo en 6 antes de elegir tu siguiente paso.'
  },
  {
    id: 'f-cal-2',
    tone: 'calmado',
    message: 'No necesitas sentir ganas para merecer descanso; descansar es parte del camino.',
    challenge: 'Regálate un minuto con los hombros sueltos y la mandíbula relajada.'
  },
  {
    id: 'f-cal-3',
    tone: 'calmado',
    message: 'Una cosa a la vez es suficiente. El resto puede esperar tranquilo en tu bandeja.',
    challenge: 'Activa Vista Ligera para despejar ruido visual en la pantalla.'
  },
  {
    id: 'f-cal-4',
    tone: 'calmado',
    message: 'Atrasarse no borra todo lo que ya has avanzado. Siempre puedes volver con suavidad.',
    challenge: 'Reprograma sin prisa una tarea pendiente de ayer para un momento cómodo.'
  },
  {
    id: 'f-cal-5',
    tone: 'calmado',
    message: 'Tu ritmo no tiene que parecerse al de nadie más para ser valioso y sostenible.',
    challenge: 'Marca un día de descanso en una rutina si hoy tu cuerpo pide pausa.'
  },
  {
    id: 'f-cal-6',
    tone: 'calmado',
    message: 'El silencio entre tareas también ordena la mente.',
    challenge: 'Mira por la ventana o un punto lejano durante 30 segundos.'
  },
  {
    id: 'f-cal-7',
    tone: 'calmado',
    message: 'Hoy basta con hacer lo amable y alcanzable. Deja espacio para respirar.',
    challenge: 'Elige una única acción de 5 minutos y date por satisfecho al terminarla.'
  },
  {
    id: 'f-cal-8',
    tone: 'calmado',
    message: 'La mente cansada exagera las pendientes; en papel siempre ocupan menos lugar.',
    challenge: 'Suelta en voz alta o por escrito eso que te pesa hoy.'
  }
];

export function createInitialState(): AppState {
  const today = getLocalDateIso(0);
  const yesterday = getLocalDateIso(-1);
  const twoDaysAgo = getLocalDateIso(-2);

  const tasks: Task[] = [
    {
      id: 'task-seed-1',
      title: 'Preparar resumen de la semana y próximos pasos',
      notes: 'Sin buscar perfección: solo 3 ideas claras para arrancar con orden.',
      categoryId: 'cat-enfoque',
      scheduledDate: today,
      timeSlot: 'mañana',
      scheduledTime: '09:30',
      estimatedMinutes: 20,
      energy: 'media',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${yesterday}T18:00:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
      microSteps: [
        { id: 'ms-1', text: 'Abrir documento en blanco o libreta y poner fecha de hoy', estimatedMinutes: 2, completed: true },
        { id: 'ms-2', text: 'Escribir 3 logros pequeños de los últimos días sin editar', estimatedMinutes: 5, completed: false },
        { id: 'ms-3', text: 'Elegir una sola prioridad suave para mañana', estimatedMinutes: 4, completed: false }
      ]
    },
    {
      id: 'task-seed-2',
      title: 'Organizar el informe mensual que tengo atascado',
      notes: 'Tarea grande ideal para probar "Dividir en micro-pasos".',
      categoryId: 'cat-estudio',
      scheduledDate: today,
      timeSlot: 'tarde',
      scheduledTime: '16:00',
      estimatedMinutes: 30,
      energy: 'alta',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${yesterday}T14:00:00.000Z`,
      updatedAt: `${today}T08:15:00.000Z`,
      microSteps: []
    },
    {
      id: 'task-seed-3',
      title: 'Llevar botella de agua al escritorio y ventilar 5 min',
      categoryId: 'cat-bienestar',
      scheduledDate: today,
      timeSlot: 'mañana',
      estimatedMinutes: 5,
      energy: 'suave',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${today}T08:10:00.000Z`,
      updatedAt: `${today}T08:10:00.000Z`,
      microSteps: []
    },
    {
      id: 'task-seed-4',
      title: 'Dejar lista la mochila o mesa para mañana',
      categoryId: 'cat-casa',
      scheduledDate: today,
      timeSlot: 'noche',
      scheduledTime: '20:30',
      estimatedMinutes: 8,
      energy: 'suave',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${today}T08:20:00.000Z`,
      updatedAt: `${today}T08:20:00.000Z`,
      microSteps: []
    },
    {
      id: 'task-overdue-1',
      title: 'Pagar factura de internet desde la app del banco',
      categoryId: 'cat-recados',
      scheduledDate: yesterday,
      timeSlot: 'tarde',
      estimatedMinutes: 5,
      energy: 'suave',
      completed: false,
      rescheduleCount: 1,
      source: 'manual',
      createdAt: `${twoDaysAgo}T12:00:00.000Z`,
      updatedAt: `${yesterday}T19:00:00.000Z`,
      microSteps: []
    },
    {
      id: 'task-overdue-2',
      title: 'Responder correo pendiente sobre la reunión del jueves',
      categoryId: 'cat-enfoque',
      scheduledDate: yesterday,
      timeSlot: 'mañana',
      estimatedMinutes: 10,
      energy: 'media',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${twoDaysAgo}T15:00:00.000Z`,
      updatedAt: `${yesterday}T16:00:00.000Z`,
      microSteps: []
    },
    {
      id: 'task-tomorrow-1',
      title: 'Comprar fruta y café para la semana',
      categoryId: 'cat-recados',
      scheduledDate: getLocalDateIso(1),
      timeSlot: 'tarde',
      scheduledTime: '17:30',
      estimatedMinutes: 20,
      energy: 'media',
      completed: false,
      rescheduleCount: 0,
      source: 'manual',
      createdAt: `${today}T08:30:00.000Z`,
      updatedAt: `${today}T08:30:00.000Z`,
      microSteps: []
    }
  ];

  const routines: Routine[] = [
    {
      id: 'routine-1',
      title: 'Arranque suave: vaso de agua + 2 min de luz natural',
      categoryId: 'cat-bienestar',
      frequency: 'daily',
      preferredSlot: 'mañana',
      estimatedMinutes: 3,
      completedDates: [getLocalDateIso(-4), getLocalDateIso(-3), getLocalDateIso(-2), yesterday],
      restDates: [],
      active: true,
      createdAt: `${getLocalDateIso(-6)}T09:00:00.000Z`
    },
    {
      id: 'routine-2',
      title: 'Reset visual de escritorio (solo 5 minutos)',
      categoryId: 'cat-casa',
      frequency: 'weekdays',
      preferredSlot: 'tarde',
      estimatedMinutes: 5,
      completedDates: [getLocalDateIso(-4), getLocalDateIso(-2)],
      restDates: [yesterday],
      active: true,
      createdAt: `${getLocalDateIso(-6)}T09:00:00.000Z`
    },
    {
      id: 'routine-3',
      title: 'Movimiento libre o caminata sin reloj',
      categoryId: 'cat-bienestar',
      frequency: 'flexible_weekly',
      weeklyTarget: 3,
      preferredSlot: 'tarde',
      estimatedMinutes: 15,
      completedDates: [getLocalDateIso(-3), yesterday],
      restDates: [],
      active: true,
      createdAt: `${getLocalDateIso(-6)}T09:00:00.000Z`
    },
    {
      id: 'routine-4',
      title: 'Cierre tranquilo: anotar una sola cosa para mañana',
      categoryId: 'cat-enfoque',
      frequency: 'daily',
      preferredSlot: 'noche',
      estimatedMinutes: 4,
      completedDates: [getLocalDateIso(-5), getLocalDateIso(-3), getLocalDateIso(-2), yesterday],
      restDates: [],
      active: true,
      createdAt: `${getLocalDateIso(-6)}T09:00:00.000Z`
    }
  ];

  const moods: MoodEntry[] = [
    { id: 'mood-1', date: getLocalDateIso(-6), timestamp: `${getLocalDateIso(-6)}T09:20:00.000Z`, mood: 'neutral', energy: 3, note: 'Día estable, arrancando con calma.' },
    { id: 'mood-2', date: getLocalDateIso(-5), timestamp: `${getLocalDateIso(-5)}T10:05:00.000Z`, mood: 'enfocado', energy: 4, note: 'Los micro-pasos me ayudaron a despegar.' },
    { id: 'mood-3', date: getLocalDateIso(-4), timestamp: `${getLocalDateIso(-4)}T11:30:00.000Z`, mood: 'baja_bateria', energy: 2, note: 'Dormí poco, prioricé victorias cortas.' },
    { id: 'mood-4', date: getLocalDateIso(-3), timestamp: `${getLocalDateIso(-3)}T09:40:00.000Z`, mood: 'radiante', energy: 5, note: 'Muy buena energía tras caminar.' },
    { id: 'mood-5', date: getLocalDateIso(-2), timestamp: `${getLocalDateIso(-2)}T16:15:00.000Z`, mood: 'saturado', energy: 2, note: 'Mucho ruido mental, activé Vista Ligera.' },
    { id: 'mood-6', date: yesterday, timestamp: `${yesterday}T10:10:00.000Z`, mood: 'enfocado', energy: 4, note: 'Mejor ritmo al dividir las entregas.' }
  ];

  const fortunes: FortuneEntry[] = [
    {
      id: 'fortune-prev-1',
      date: yesterday,
      cracked: true,
      crackedAt: `${yesterday}T09:15:00.000Z`,
      message: 'Un paso imperfecto hoy vale más que un plan brillante esperando el momento ideal.',
      challenge: 'Elige una tarea y dedica solo 90 segundos a abrir lo que necesitas.',
      tone: 'motivador',
      source: 'local',
      savedFavorite: true,
      challengeCompleted: true
    }
  ];

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    tasks,
    routines,
    moods,
    fortunes,
    routingLogs: [],
    preferences: {
      tone: 'motivador',
      theme: 'sistema',
      lightViewMode: false,
      workspaceId: 'mi-espacio-claro'
    },
    gemini: {
      routingMode: 'auto',
      allowFallback: true,
      sessionOnlyKey: false,
      customModels: { ...DEFAULT_CUSTOM_MODELS },
      lastTestStatus: 'unconfigured'
    }
  };
}
