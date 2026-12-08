import { describe, it, expect } from 'vitest';
import { collectDossierData, DOSSIER_STORAGE_KEYS } from '../dossierZipGenerator';

describe('dossierZipGenerator — collectDossierData', () => {
  it('maps real localStorage keys for EPP, Trainings, Extinguishers, RGRL, RAR and Measurements', () => {
    expect(DOSSIER_STORAGE_KEYS.ppe).toContain('ppe_items');
    expect(DOSSIER_STORAGE_KEYS.trainings).toContain('ehs_trainings_db');
    expect(DOSSIER_STORAGE_KEYS.extinguishers).toContain('extinguishers_inventory');
    expect(DOSSIER_STORAGE_KEYS.rgrl).toContain('rgrl_surveys_db');
    expect(DOSSIER_STORAGE_KEYS.rar).toContain('rar_surveys_db');
    expect(DOSSIER_STORAGE_KEYS.noise).toContain('noise_assessments_db');
    expect(DOSSIER_STORAGE_KEYS.grounding).toContain('grounding_protocols_db');
  });

  it('collects and counts real records filtered by active company', () => {
    const fakeStore: Record<string, any[]> = {
      rgrl_surveys_db: [{ id: 'r1', empresa: 'Planta Sur' }, { id: 'r2', empresa: 'Otra Empresa' }],
      ehs_capa_db: [{ id: 'c1', company: 'Planta Sur', title: 'Reponer matafuego' }],
      fireload_history: [{ id: 'f1', razonSocial: 'Planta Sur S.A.', sector: 'Depósito' }],
      extinguishers_inventory: [{ id: 'e1', empresa: 'Planta Sur', numero: '01' }],
      ats_history: [{ id: 'a1', empresa: 'Planta Sur', tarea: 'Trabajo en altura' }],
      ppe_items: [{ id: 10, company: 'Planta Sur', type: 'Casco de seguridad', responsible: 'Juan' }],
      ehs_trainings_db: [{ id: 't1', empresa: 'Planta Sur', topic: 'Uso de EPP' }],
      ehs_toolbox_talks: [{ id: 'tb1', empresa: 'Planta Sur', tema: 'Orden y limpieza' }],
    };

    const snapshot = collectDossierData('Planta Sur', (k) => fakeStore[k] || []);
    expect(snapshot.rgrl.length).toBe(1);
    expect(snapshot.capas.length).toBe(1);
    expect(snapshot.folderCounts.programas).toBe(2);
    expect(snapshot.folderCounts.mediciones).toBe(1);
    expect(snapshot.folderCounts.equipos).toBe(1);
    expect(snapshot.folderCounts.permisos).toBe(1);
    expect(snapshot.folderCounts.personal).toBe(3);
    expect(snapshot.totalRecords).toBe(8);
  });

  it('returns zero counts cleanly when storage is empty', () => {
    const snapshot = collectDossierData('Empresa Vacía', () => []);
    expect(snapshot.totalRecords).toBe(0);
    expect(snapshot.folderCounts).toEqual({
      programas: 0,
      mediciones: 0,
      equipos: 0,
      permisos: 0,
      personal: 0,
    });
  });
});
