import { describe, it, expect } from 'vitest';
import { normalizeCapaRecord, isCapaOverdue } from '../capaWorkflow';

describe('CAPA — Normalizador Universal y Control de Vencimientos', () => {
  it('normaliza CAPAs legacy en español (Pendiente/Crítica/assignedTo) al esquema estándar de CAPAManager', () => {
    const legacy = {
      id: 'CAPA-100',
      title: 'Matafuego despresurizado',
      description: 'Manómetro en zona roja',
      sourceModule: 'extingushers',
      severity: 'Crítica',
      assignedTo: 'Juan Pérez',
      location: 'Depósito 1',
      status: 'Pendiente',
      dueDate: '2026-12-01',
      correctiveAction: 'Recargar extintor ABC 5 kg'
    };

    const norm = normalizeCapaRecord(legacy);
    expect(norm.status).toBe('open');
    expect(norm.priority).toBe('critical');
    expect(norm.source).toBe('inspection');
    expect(norm.responsible).toBe('Juan Pérez');
    expect(norm.actions.length).toBe(1);
    expect(norm.actions[0].description).toBe('Recargar extintor ABC 5 kg');
  });

  it('fusiona correctiveActions (de Auditorías/IA) dentro de actions para el PDF', () => {
    const fromAudit = {
      id: 'CAPA-AUD-1',
      title: 'Falta disyuntor diferencial',
      status: 'open',
      priority: 'high',
      source: 'audit',
      correctiveActions: [
        { id: 'a1', description: 'Instalar diferencial 30mA', responsible: 'Mantenimiento', completed: false }
      ]
    };

    const norm = normalizeCapaRecord(fromAudit);
    expect(norm.actions.length).toBe(1);
    expect(norm.actions[0].description).toBe('Instalar diferencial 30mA');
  });

  it('detecta CAPAs vencidas con días de atraso e ignora cerradas o completadas', () => {
    const ref = new Date('2026-12-10T12:00:00');
    const ov = isCapaOverdue({ dueDate: '2026-12-05', status: 'open' }, ref);
    expect(ov.overdue).toBe(true);
    expect(ov.daysOverdue).toBeGreaterThanOrEqual(4);

    const closed = isCapaOverdue({ dueDate: '2026-12-01', status: 'closed' }, ref);
    expect(closed.overdue).toBe(false);

    const future = isCapaOverdue({ dueDate: '2026-12-20', status: 'in_progress' }, ref);
    expect(future.overdue).toBe(false);
  });
});
