import { describe, it, expect } from 'vitest';
import {
  TOOLBOX_TOPICS_TEMPLATES,
  getToolboxTopicScript,
  mergeWorkersDirectory,
  mergeImportedAttendees,
  cloneToolboxTalkForShift,
  validateToolboxTalkForm,
} from '../toolboxHelpers';

describe('toolboxHelpers — Charlas de 5 Minutos', () => {
  it('provides 15 topic templates with structured 5-minute scripts', () => {
    expect(TOOLBOX_TOPICS_TEMPLATES.length).toBe(15);
    for (const t of TOOLBOX_TOPICS_TEMPLATES) {
      expect(t.script).toContain('RIESGOS CLAVE');
      expect(t.script).toContain('EPP OBLIGATORIO');
      expect(t.script).toContain('PREGUNTA DE CIERRE');
    }
    expect(getToolboxTopicScript('Uso correcto de EPP')).toContain('REGLAS DE ORO');
    expect(getToolboxTopicScript('tema inexistente')).toBeNull();
  });

  it('merges and deduplicates workers from medical and roster lists', () => {
    const medical = [
      { nombre: 'Juan Pérez', dni: '30.123.456', sector: 'Planta' },
      { workerName: 'María Gómez', cuil: '27-33445566-1', area: 'Depósito' },
    ];
    const roster = [
      { fullName: 'Juan Pérez', dni: '30123456', sector: 'Planta' },
      { nombre: 'Carlos López', dni: '28999111', puesto: 'Mantenimiento' },
    ];
    const merged = mergeWorkersDirectory(medical, roster);
    expect(merged.length).toBe(3);
    expect(merged.map((w) => w.nombre)).toEqual(['Carlos López', 'Juan Pérez', 'María Gómez']);
  });

  it('imports attendees without duplicating existing DNI or name and removes blank rows', () => {
    const current = [
      { id: '1', nombre: '', dni: '', firma: false },
      { id: '2', nombre: 'Juan Pérez', dni: '30123456', firma: true },
    ];
    const selected = [
      { nombre: 'Juan Pérez', dni: '30.123.456' },
      { nombre: 'Ana Torres', dni: '35111222' },
    ];
    const { merged, addedCount } = mergeImportedAttendees(current, selected);
    expect(addedCount).toBe(1);
    expect(merged.length).toBe(2);
    expect(merged[1].nombre).toBe('Ana Torres');
    expect(merged[1].firma).toBe(false);
  });

  it('clones a talk for another shift preserving content and resetting attendees/signatures', () => {
    const original = {
      id: 'talk-1',
      fecha: '2026-10-01',
      empresa: 'Planta Norte',
      area: 'Logística',
      responsable: 'Ing. Gómez',
      cargoResponsable: 'H&S',
      tema: 'Uso correcto de EPP',
      desarrollo: 'Guión completo...',
      observaciones: 'Revisar cascos',
      asistentes: [{ id: 'a1', nombre: 'Juan', dni: '123', firma: true, firmaImagen: 'data:image/png;base64,xxx' }],
      operatorSignature: 'data:image/png;base64,op',
      supervisorSignature: 'data:image/png;base64,sup',
    };
    const cloned = cloneToolboxTalkForShift(original, '2026-12-07');
    expect(cloned.id).toBe('');
    expect(cloned.fecha).toBe('2026-12-07');
    expect(cloned.tema).toBe('Uso correcto de EPP');
    expect(cloned.desarrollo).toBe('Guión completo...');
    expect(cloned.asistentes.length).toBe(1);
    expect(cloned.asistentes[0].nombre).toBe('');
    expect(cloned.operatorSignature).toBe('');
    expect(cloned.supervisorSignature).toBe('');
  });

  it('validates required tema and responsable fields', () => {
    expect(validateToolboxTalkForm({ tema: '', responsable: '' }).valid).toBe(false);
    expect(validateToolboxTalkForm({ tema: 'EPP', responsable: '' }).valid).toBe(false);
    expect(validateToolboxTalkForm({ tema: 'EPP', responsable: 'Ing. Gómez' }).valid).toBe(true);
  });
});
