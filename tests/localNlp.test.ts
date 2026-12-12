import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../src/data/defaults.js';
import {
  generateLocalMicroSteps,
  parseNaturalLanguageCapture
} from '../src/services/localNlp.js';

describe('localNlp', () => {
  it('separates Spanish multi-task capture with dates, times, durations, and categories', () => {
    const today = '2026-12-12';
    const parsed = parseNaturalLanguageCapture(
      'Mañana a las 10 pagar internet y estudiar 20 min física por la tarde',
      DEFAULT_CATEGORIES,
      today
    );

    expect(parsed.length).toBe(2);

    expect(parsed[0].title.toLowerCase()).toContain('pagar internet');
    expect(parsed[0].scheduledDate).toBe('2026-12-13');
    expect(parsed[0].scheduledTime).toBe('10:00');
    expect(parsed[0].timeSlot).toBe('mañana');
    expect(parsed[0].categoryId).toBe('cat-recados');

    expect(parsed[1].title.toLowerCase()).toContain('estudiar');
    expect(parsed[1].scheduledDate).toBe('2026-12-13');
    expect(parsed[1].timeSlot).toBe('tarde');
    expect(parsed[1].estimatedMinutes).toBe(20);
    expect(parsed[1].categoryId).toBe('cat-estudio');
  });

  it('generates short frictionless micro-steps and ultra-tiny sub-steps', () => {
    const full = generateLocalMicroSteps('Organizar informe mensual', 'calmado');
    expect(full.steps.length).toBeGreaterThanOrEqual(3);
    expect(full.steps[0].estimatedMinutes).toBeLessThanOrEqual(3);

    const smaller = generateLocalMicroSteps(
      'Organizar informe mensual',
      'directo',
      full.steps[0].text
    );
    expect(smaller.steps.length).toBe(2);
    expect(smaller.steps[0].estimatedMinutes).toBeLessThanOrEqual(2);
  });
});
