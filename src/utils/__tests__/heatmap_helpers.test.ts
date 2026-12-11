import { describe, it, expect } from 'vitest';
import {
  filterHeatmapsByCompany,
  summarizeHeatPoints,
  buildHeatmapCapaPayload,
  buildHeatmapCsvRows,
  type HeatmapData,
  type HeatPoint,
} from '../heatmapHelpers';

describe('heatmapHelpers', () => {
  const samplePoints: HeatPoint[] = [
    { id: 'p1', x: 25.4, y: 40.2, severity: 'alta', description: 'Choque de autoelevadores en pasillo central' },
    { id: 'p2', x: 60.0, y: 70.5, severity: 'media', description: 'Piso húmedo en lavado' },
    { id: 'p3', x: 10.0, y: 15.0, severity: 'baja', description: 'Señalización desgastada' },
  ];

  const sampleMaps: HeatmapData[] = [
    {
      id: 'm1',
      companyId: 'c1',
      companyName: 'Planta Norte',
      title: 'Nave 1',
      image: 'data:image/jpeg;base64,abc',
      points: samplePoints,
      createdAt: '2026-05-10T10:00:00Z',
    },
    {
      id: 'm2',
      companyId: 'c2',
      companyName: 'Planta Sur',
      title: 'Depósito',
      image: 'data:image/jpeg;base64,def',
      points: [],
      createdAt: '2026-05-11T10:00:00Z',
    },
  ];

  it('filters heatmaps by active company id or name', () => {
    const filtered = filterHeatmapsByCompany(sampleMaps, { id: 'c1', name: 'Planta Norte' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('m1');
  });

  it('summarizes heat points by severity', () => {
    expect(summarizeHeatPoints(samplePoints)).toEqual({
      total: 3,
      alta: 1,
      media: 1,
      baja: 1,
    });
  });

  it('builds a high-priority CAPA payload from a critical heat point', () => {
    const capa = buildHeatmapCapaPayload('Nave 1', samplePoints[0], 1, 'Planta Norte');
    expect(capa.priority).toBe('alta');
    expect(capa.severity).toBe('critica');
    expect(capa.companyName).toBe('Planta Norte');
    expect(capa.description).toContain('X: 25.4%');
    expect(capa.description).toContain('Choque de autoelevadores');
  });

  it('builds numbered CSV rows for export', () => {
    const rows = buildHeatmapCsvRows('Nave 1', samplePoints, 'Planta Norte');
    expect(rows).toHaveLength(3);
    expect(rows[0].numero).toBe(1);
    expect(rows[0].severidad).toBe('Alta (Crítica)');
    expect(rows[1].coordX).toBe('60.0%');
  });
});
