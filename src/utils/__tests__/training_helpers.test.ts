import { describe, it, expect } from 'vitest';
import {
  buildTrainingDraftFromMandatoryTopic,
  cloneTrainingForNewShift,
  buildRetrainingDraftForFailed
} from '../trainingHelpers';

describe('Capacitaciones — Plan Anual SRT 905/15, Clonación y Re-capacitación', () => {
  it('genera un borrador reglamentario completo desde una temática obligatoria faltante', () => {
    const draft = buildTrainingDraftFromMandatoryTopic('electrico', {
      expositor: 'Lic. Leo Rodriguez',
      matriculaExpositor: 'MAT-1234',
      empresa: 'Planta Industrial S.A.',
      todayIso: '2026-12-10'
    });

    expect(draft.tema).toContain('Riesgo Eléctrico');
    expect(draft.tipoCapacitacion).toBe('Riesgo Eléctrico');
    expect(draft.expositor).toBe('Lic. Leo Rodriguez');
    expect(draft.matriculaExpositor).toBe('MAT-1234');
    expect(draft.empresa).toBe('Planta Industrial S.A.');
    expect(draft.objetivo).toContain('Dec. 351/79');
  });

  it('clona una capacitación para otro turno reiniciando asistentes y firmas', () => {
    const cloned = cloneTrainingForNewShift(
      {
        id: 'tr-1',
        tema: 'Uso de Extintores',
        fecha: '2026-10-01',
        expositor: 'Ing. Ruiz',
        asistentes: [{ nombre: 'Juan', dni: '30111222', nota: '9' }],
        signature: 'data:image/png;base64,abc'
      },
      '2026-12-10'
    );

    expect(cloned.id).toBeUndefined();
    expect(cloned.fecha).toBe('2026-12-10');
    expect(cloned.signature).toBe('');
    expect(cloned.asistentes).toHaveLength(1);
    expect(cloned.asistentes[0].nombre).toBe('');
  });

  it('filtra solo asistentes desaprobados (< 7) para generar la re-capacitación', () => {
    const res = buildRetrainingDraftForFailed(
      {
        id: 'tr-2',
        tema: 'Trabajo en Altura',
        asistentes: [
          { nombre: 'Aprobado Uno', dni: '111', puesto: 'Operario', nota: '9' },
          { nombre: 'Desaprobado Uno', dni: '222', puesto: 'Ayudante', nota: '5' },
          { nombre: 'Desaprobado Dos', dni: '333', puesto: 'Montador', nota: '6.5' }
        ]
      },
      7,
      '2026-12-10'
    );

    expect(res.failedCount).toBe(2);
    expect(res.draft.tema).toContain('[Re-capacitación]');
    expect(res.draft.asistentes).toHaveLength(2);
    expect(res.draft.asistentes[0].nombre).toBe('Desaprobado Uno');
    expect(res.draft.asistentes[0].nota).toBe('');
  });
});
