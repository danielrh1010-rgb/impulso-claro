import { describe, expect, it } from 'vitest';
import { DEFAULT_CUSTOM_MODELS } from '../src/data/defaults.js';
import {
  buildDirectPromptAndSchema,
  classifyHttpOrNetworkStatus,
  extractInteractionOutputText,
  selectModelForTask
} from '../src/services/geminiRouter.js';
import { classifyGeminiError } from '../server/geminiService.js';
import type { GeminiSettings } from '../src/types.js';

const baseSettings: GeminiSettings = {
  routingMode: 'auto',
  allowFallback: true,
  sessionOnlyKey: false,
  customModels: { ...DEFAULT_CUSTOM_MODELS },
  lastTestStatus: 'unconfigured'
};

describe('geminiRouter', () => {
  it('routes short capture and fortunes to gemini-3.5-flash-lite and deep unblock to gemini-4-neon in auto mode', () => {
    const shortCap = selectModelForTask('quick_capture', baseSettings, 'pagar luz hoy');
    expect(shortCap.model).toBe('gemini-3.5-flash-lite');

    const longCap = selectModelForTask(
      'quick_capture',
      baseSettings,
      'Tengo un proyecto grande de fin de año que me agobia mucho porque incluye revisar varias facturas, hablar con el equipo, preparar la presentación y cerrar todo antes del viernes'
    );
    expect(longCap.model).toBe('gemini-4-hydrogen');

    const fortune = selectModelForTask('daily_fortune', baseSettings);
    expect(fortune.model).toBe('gemini-3.5-flash-lite');

    const deep = selectModelForTask('deep_unblock', baseSettings, 'Atascado en tesis');
    expect(deep.model).toBe('gemini-4-neon');
    expect(deep.thinkingLevel).toBe('medium');
  });

  it('respects eco, power, and custom routing modes', () => {
    const eco = selectModelForTask('deep_unblock', { ...baseSettings, routingMode: 'eco' });
    expect(eco.model).toBe('gemini-3.5-flash-lite');

    const power = selectModelForTask('quick_capture', { ...baseSettings, routingMode: 'power' });
    expect(power.model).toBe('gemini-4-hydrogen');

    const custom = selectModelForTask('daily_fortune', {
      ...baseSettings,
      routingMode: 'custom',
      customModels: { ...DEFAULT_CUSTOM_MODELS, daily_fortune: 'gemini-4-carbon' }
    });
    expect(custom.model).toBe('gemini-4-carbon');
  });

  it('classifies HTTP 401/403, 429, and network failures cleanly', () => {
    expect(classifyHttpOrNetworkStatus(401, 'API_KEY_INVALID').status).toBe('invalid_key');
    expect(classifyHttpOrNetworkStatus(429, 'RESOURCE_EXHAUSTED quota').status).toBe('quota_exceeded');
    expect(classifyHttpOrNetworkStatus(undefined, 'Failed to fetch').status).toBe('network_error');

    expect(
      classifyGeminiError({
        statusCode: 400,
        body: '{"error":{"message":"API key not valid","status":"INVALID_ARGUMENT"}}',
        message: '400 API error occurred'
      }).status
    ).toBe('invalid_key');

    expect(
      classifyGeminiError({
        statusCode: 429,
        body: 'RESOURCE_EXHAUSTED',
        message: '429 Too Many Requests'
      }).status
    ).toBe('quota_exceeded');
  });

  it('builds direct REST schemas and extracts model_output text cleanly', () => {
    expect(
      extractInteractionOutputText({
        steps: [
          { type: 'thought', content: [{ type: 'text', text: 'internal' }] },
          { type: 'model_output', content: [{ type: 'text', text: '{"ok":true}' }] }
        ]
      })
    ).toBe('{"ok":true}');

    const captureReq = buildDirectPromptAndSchema({
      taskType: 'quick_capture',
      tone: 'motivador',
      todayIso: '2026-12-12',
      categories: [{ id: 'cat-enfoque', name: 'Enfoque' }],
      inputText: 'Pagar luz hoy'
    });
    expect(captureReq.systemInstruction).toContain('2026-12-12');
    expect(captureReq.schema).toHaveProperty('properties.tasks');
  });
});
