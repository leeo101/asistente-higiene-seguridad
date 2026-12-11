import { describe, it, expect } from 'vitest';
import {
  isValidEmail,
  bumpContactToTop,
  collectAttachableDocuments,
  buildChatTranscript,
} from '../professionalChatHelpers';

describe('professionalChatHelpers', () => {
  it('valida correos electrónicos correctamente', () => {
    expect(isValidEmail('ing.perez@empresa.com.ar')).toBe(true);
    expect(isValidEmail('sin-arroba.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  it('sube el contacto con actividad reciente al inicio de la lista', () => {
    const list = [
      { uid: 'a', lastMsg: 'viejo' },
      { uid: 'b', lastMsg: 'medio' },
      { uid: 'c', lastMsg: 'otro' },
    ];
    const next = bumpContactToTop(list, 'c', (item) => ({ ...item, lastMsg: 'nuevo' }));
    expect(next.map((i) => i.uid)).toEqual(['c', 'a', 'b']);
    expect(next[0].lastMsg).toBe('nuevo');
  });

  it('recopila documentos adjuntables de los 10 módulos incluyendo Informes, PTAR, Accidentes, Iluminación y Mapas', () => {
    const mockStorage: Record<string, any[]> = {
      ats_history: [{ id: 'ats-1', empresa: 'Planta A', tarea: 'Altura' }],
      reports_history: [{ id: 'rep-1', title: 'Relevamiento General', empresa: 'Planta A' }],
      work_permits_history: [{ id: 'ptar-1', workType: 'Trabajo en Caliente', location: 'Nave 2' }],
      accident_history: [{ id: 'acc-1', injuredName: 'Juan Pérez', severity: 'Leve' }],
      lighting_history: [{ id: 'lux-1', empresa: 'Planta A', sector: 'Oficinas' }],
      risk_map_history: [{ id: 'rm-1', title: 'Plano Planta Baja', empresa: 'Planta A' }],
    };
    const docs = collectAttachableDocuments((k) => mockStorage[k] || []);
    expect(docs).toHaveLength(6);
    expect(docs.map((d) => d.cat)).toEqual(
      expect.arrayContaining(['ats', 'report', 'workpermit', 'accident', 'lighting', 'riskmap'])
    );
  });

  it('genera transcripción técnica legible con detalle de adjuntos PDF', () => {
    const txt = buildChatTranscript(
      { name: 'Ing. Carlos Mendoza', email: 'carlos@hys.com', license: 'MP-4821', profession: 'EHS' },
      [
        {
          senderName: 'Tú',
          text: 'Adjunto informe',
          timestamp: new Date(2026, 6, 15, 10, 30).getTime(),
          attachment: { title: 'Carga de Fuego', typeLabel: 'PDF', publicUrl: 'https://app/v/1' },
        },
      ],
      'Lic. Ana',
      new Date(2026, 6, 15, 11, 0)
    );
    expect(txt).toContain('ACTA DE INTERCAMBIO TÉCNICO');
    expect(txt).toContain('Ing. Carlos Mendoza (MP-4821)');
    expect(txt).toContain('Adjunto [PDF]: Carga de Fuego');
  });
});
