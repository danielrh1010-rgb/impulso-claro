export type AiTone = 'motivador' | 'humoristico' | 'directo' | 'calmado';

export type ThemeMode = 'sistema' | 'claro' | 'oscuro' | 'salvia' | 'arena';

export type MoodType = 'radiante' | 'enfocado' | 'neutral' | 'baja_bateria' | 'saturado';

export type EnergyLevel = 'suave' | 'media' | 'alta';

export type TimeSlot = 'mañana' | 'tarde' | 'noche' | 'sin_hora';

export type GeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export type RoutingMode = 'auto' | 'eco' | 'power' | 'custom';

export type RoutingTaskType =
  | 'quick_capture'
  | 'micro_steps'
  | 'deep_unblock'
  | 'daily_fortune'
  | 'compassionate_replan'
  | 'voice_audio_plan';

export type GeminiConnectionStatus =
  | 'unconfigured'
  | 'testing'
  | 'connected'
  | 'invalid_key'
  | 'quota_exceeded'
  | 'network_error';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export interface Category {
  id: string;
  name: string;
  color: string;
  emoji: string;
}

export interface MicroStep {
  id: string;
  text: string;
  estimatedMinutes: number;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  notes?: string;
  categoryId: string;
  scheduledDate: string; // YYYY-MM-DD local date
  timeSlot: TimeSlot;
  scheduledTime?: string; // HH:mm
  estimatedMinutes: number;
  energy: EnergyLevel;
  completed: boolean;
  completedAt?: string;
  microSteps: MicroStep[];
  createdAt: string;
  updatedAt: string;
  rescheduleCount: number;
  released?: boolean;
  source?: 'manual' | 'voice' | 'gemini' | 'local_nlp';
}

export type RoutineFrequency = 'daily' | 'weekdays' | 'specific_days' | 'flexible_weekly';

export interface Routine {
  id: string;
  title: string;
  categoryId: string;
  frequency: RoutineFrequency;
  daysOfWeek?: number[]; // 0=Dom .. 6=Sab
  weeklyTarget?: number; // for flexible_weekly
  preferredSlot: TimeSlot;
  estimatedMinutes: number;
  completedDates: string[]; // YYYY-MM-DD
  restDates: string[]; // guilt-free skip/rest days
  active: boolean;
  createdAt: string;
}

export interface MoodEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  mood: MoodType;
  energy: number; // 1..5
  note?: string;
}

export interface FortuneTemplate {
  id: string;
  tone: AiTone;
  message: string;
  challenge: string;
}

export interface FortuneEntry {
  id: string;
  date: string; // YYYY-MM-DD
  cracked: boolean;
  crackedAt?: string;
  message: string;
  challenge: string;
  tone: AiTone;
  source: 'gemini' | 'local';
  savedFavorite?: boolean;
  challengeCompleted?: boolean;
}

export interface RoutingLogEntry {
  id: string;
  timestamp: string;
  taskType: RoutingTaskType;
  requestedModel: GeminiModelId;
  modelUsed: GeminiModelId | 'local-engine';
  source: 'gemini' | 'local';
  fallbackApplied: boolean;
  latencyMs: number;
  totalTokens?: number;
  reason: string;
}

export interface GeminiSettings {
  routingMode: RoutingMode;
  allowFallback: boolean;
  sessionOnlyKey: boolean;
  customModels: Record<RoutingTaskType, GeminiModelId>;
  lastTestStatus: GeminiConnectionStatus;
  lastTestedAt?: string;
  lastTestMessage?: string;
  lastTestLatencyMs?: number;
}

export interface UserPreferences {
  tone: AiTone;
  theme: ThemeMode;
  lightViewMode: boolean; // top 3 tasks focus mode
  workspaceId: string;
}

export interface AppState {
  version: number;
  updatedAt: string;
  categories: Category[];
  tasks: Task[];
  routines: Routine[];
  moods: MoodEntry[];
  fortunes: FortuneEntry[];
  routingLogs: RoutingLogEntry[];
  preferences: UserPreferences;
  gemini: GeminiSettings;
}

export interface ParsedCaptureTask {
  title: string;
  categoryId: string;
  scheduledDate: string;
  timeSlot: TimeSlot;
  scheduledTime?: string;
  estimatedMinutes: number;
  energy: EnergyLevel;
  suggestMicroSteps?: boolean;
  microSteps?: string[];
}

export interface RoutingTelemetry {
  taskType: RoutingTaskType;
  requestedModel: GeminiModelId;
  modelUsed: GeminiModelId | 'local-engine';
  source: 'gemini' | 'local';
  fallbackApplied: boolean;
  latencyMs: number;
  totalTokens?: number;
  reason: string;
}
