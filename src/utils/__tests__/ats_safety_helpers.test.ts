import { describe, it, expect } from 'vitest';
import {
  detectRequiredSpecificPermits,
  detectWeatherStopWork,
  hasChecklistEppCompliance,
  isExecutionDateRetroactive,
  validateATSBeforeSave
} from '../atsSafetyHelpers';

describe('ATS — Permisos Específicos, Stop Work Climático y Validaciones de Guardado', () => {
  it('detecta permisos específicos según la tarea y etapas operativas', () => {
    const permits = detectRequiredSpecificPermits('Soldadura en altura sobre andamio tubular', [
      { paso: 'Bloqueo LOTO de línea eléctrica', riesgo: 'Arco eléctrico en tablero', control: 'Candado personal' }
    ]);
    const ids = permits.map((p) => p.id);
    expect(ids).toContain('altura');
    expect(ids).toContain('caliente');
    expect(ids).toContain('loto');
    expect(ids).toContain('electrico');
  });

  it('activa Stop Work climático ante tormenta eléctrica o viento fuerte en altura/izaje', () => {
    const stormHeight = detectWeatherStopWork('Tormenta Eléctrica', 'Montaje de techo metálico en altura');
    expect(stormHeight.stopWork).toBe(true);

    const windCrane = detectWeatherStopWork('Viento Fuerte', 'Izaje de estructura con grúa');
    expect(windCrane.stopWork).toBe(true);

    const sunny = detectWeatherStopWork('Soleado / Normal', 'Montaje de techo metálico en altura');
    expect(sunny.stopWork).toBe(false);
  });

  it('bloquea guardado si falta empresa/tarea/pasos o si hay un operario NO APTO en el padrón médico', () => {
    const emptyRes = validateATSBeforeSave({ empresa: '', tarea: '', tareas: [] });
    expect(emptyRes.canSave).toBe(false);
    expect(emptyRes.blockingErrors.length).toBeGreaterThanOrEqual(3);

    const noAptoRes = validateATSBeforeSave(
      {
        empresa: 'Planta Industrial S.A.',
        tarea: 'Mantenimiento preventivo',
        clima: 'Soleado / Normal',
        tareas: [{ paso: 'Desenergizar', riesgo: 'Contacto eléctrico', control: 'LOTO' }],
        trabajadores: [{ nombre: 'Juan Pérez', dni: '30111222' }]
      },
      () => ({ status: 'no_apto', isValid: false })
    );
    expect(noAptoRes.canSave).toBe(false);
    expect(noAptoRes.blockingErrors.some((e) => e.includes('BLOQUEO MÉDICO'))).toBe(true);

    const validWithWarning = validateATSBeforeSave(
      {
        empresa: 'Planta Industrial S.A.',
        tarea: 'Trabajo en altura en techo',
        clima: 'Viento Fuerte',
        tareas: [{ paso: 'Colocar arnés', riesgo: 'Caída', control: 'Línea de vida' }],
        trabajadores: [{ nombre: 'Ana Gómez', dni: '32111222' }]
      },
      () => ({ status: 'vencido', isValid: false })
    );
    expect(validWithWarning.canSave).toBe(true);
    expect(validWithWarning.warnings.length).toBe(2);
  });

  it('exige coherencia de EPP si el checklist marca CUMPLE en EPP pero el listado principal está vacío', () => {
    const checklist = [
      { categoria: 'EPP Y CALZADO', pregunta: '¿Se dispone de los EPP necesarios?', estado: 'Cumple' }
    ];
    expect(hasChecklistEppCompliance(checklist)).toBe(true);

    const res = validateATSBeforeSave({
      empresa: 'Planta Industrial S.A.',
      tarea: 'Soldadura',
      epps: [],
      checklist,
      tareas: [{ paso: 'Soldar', riesgo: 'Chispas', control: 'Biombo ignífugo' }]
    });
    expect(res.canSave).toBe(false);
    expect(res.blockingErrors.some((e) => e.includes('COHERENCIA EPP'))).toBe(true);
  });

  it('detecta fecha de ejecución retroactiva respecto a la fecha de emisión', () => {
    const refDate = new Date(2026, 11, 31); // 2026-12-31
    expect(isExecutionDateRetroactive('2026-12-28', refDate)).toEqual({ retroactive: true, daysBehind: 3 });
    expect(isExecutionDateRetroactive('2026-12-31', refDate)).toEqual({ retroactive: false, daysBehind: 0 });
    expect(isExecutionDateRetroactive('2027-01-05', refDate)).toEqual({ retroactive: false, daysBehind: 0 });
  });
});
