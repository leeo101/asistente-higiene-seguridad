import { describe, it, expect } from 'vitest';
import {
  collectDossierData,
  evaluateDossierReadiness,
  buildDossierZipFileName,
  DOSSIER_STORAGE_KEYS
} from '../dossierZipGenerator';

describe('dossierZipGenerator — collectDossierData & readiness', () => {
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

  it('excludes sensitive medical & PSA records when includeMedicalSensitive is false', () => {
    const fakeStore: Record<string, any[]> = {
      ehs_medical_db: [{ id: 'm1', empresa: 'Planta Sur', workerName: 'Juan' }],
      alcohol_drug_controls_db: [{ id: 'p1', empresa: 'Planta Sur', workerName: 'Juan' }],
      ppe_items: [{ id: 'e1', company: 'Planta Sur', type: 'Casco' }],
    };

    const withoutMedical = collectDossierData('Planta Sur', (k) => fakeStore[k] || [], { includeMedicalSensitive: false });
    expect(withoutMedical.medical.length).toBe(0);
    expect(withoutMedical.psa.length).toBe(0);
    expect(withoutMedical.folderCounts.personal).toBe(1);

    const withMedical = collectDossierData('Planta Sur', (k) => fakeStore[k] || [], { includeMedicalSensitive: true });
    expect(withMedical.medical.length).toBe(1);
    expect(withMedical.psa.length).toBe(1);
    expect(withMedical.folderCounts.personal).toBe(3);
  });

  it('flags expired extinguishers and measurements as observado instead of 100% vigente', () => {
    const now = new Date(2027, 0, 1);
    const fakeStore: Record<string, any[]> = {
      rgrl_surveys_db: [{ id: 'r1', empresa: 'Planta Sur', fecha: '2026-10-01' }],
      rar_surveys_db: [{ id: 'ra1', empresa: 'Planta Sur', fecha: '2026-10-01' }],
      ppe_items: [{ id: 'p1', company: 'Planta Sur', purchaseDate: '2026-11-01', lifeMonths: 12 }],
      ehs_trainings_db: [{ id: 't1', empresa: 'Planta Sur', date: '2026-09-01' }],
      extinguishers_inventory: [
        { id: 'e1', empresa: 'Planta Sur', vencimientoRecarga: '2026-06-01', vencimientoPH: '2028-01-01' }
      ],
      lighting_history: [{ id: 'l1', empresa: 'Planta Sur', fecha: '2025-01-01' }],
    };

    const snapshot = collectDossierData('Planta Sur', (k) => fakeStore[k] || []);
    const readiness = evaluateDossierReadiness(snapshot, now);
    expect(readiness.totalExpired).toBe(2);
    expect(readiness.observadoCount).toBe(2);
    expect(readiness.vigenteCount).toBe(4);
    expect(readiness.pct).toBeLessThan(100);
  });

  it('sanitizes ZIP filename without double underscores and formats Argentine date', () => {
    const name = buildDossierZipFileName('Establecimiento Industrial S.A.', new Date(2027, 0, 1));
    expect(name).toBe('Dossier_HS_Establecimiento_Industrial_S_A_01-01-2027.zip');
    expect(name).not.toContain('__');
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
