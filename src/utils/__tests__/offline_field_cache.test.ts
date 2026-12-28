import { describe, it, expect, beforeEach } from 'vitest';
import { FIELD_OFFLINE_MODULES, getOfflineFieldStatus } from '../offlineFieldCache';
import { isIOSDevice } from '../pdfHelper';

describe('offlineFieldCache & iOS helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('expone la lista de módulos críticos de campo para precarga offline', () => {
    expect(FIELD_OFFLINE_MODULES.length).toBeGreaterThanOrEqual(10);
    const ids = FIELD_OFFLINE_MODULES.map((m) => m.id);
    expect(ids).toContain('ats');
    expect(ids).toContain('work-permit');
    expect(ids).toContain('extintores');
    expect(ids).toContain('checklist');
  });

  it('devuelve estado inicial no preparado cuando no hay marca en localStorage', () => {
    const status = getOfflineFieldStatus();
    expect(status.ready).toBe(false);
    expect(status.cachedCount).toBe(0);
    expect(status.totalCount).toBe(FIELD_OFFLINE_MODULES.length);
    expect(status.updatedAt).toBeNull();
  });

  it('lee correctamente el estado guardado en localStorage', () => {
    const iso = '2026-12-28T00:00:00.000Z';
    localStorage.setItem(
      'hys_offline_field_ready_v1',
      JSON.stringify({ ready: true, cachedCount: 15, totalCount: 15, updatedAt: iso })
    );
    const status = getOfflineFieldStatus();
    expect(status.ready).toBe(true);
    expect(status.cachedCount).toBe(15);
    expect(status.updatedAt).toBe(iso);
  });

  it('detecta dispositivos no-iOS en entorno jsdom por defecto', () => {
    expect(isIOSDevice()).toBe(false);
  });
});
