import { MANDATORY_TRAINING_TOPICS, type MandatoryTopicKey } from '../types/training';

export interface TrainingWorkerCandidate {
  nombre: string;
  dni: string;
  puesto: string;
}

const TOPIC_CATEGORY_MAP: Record<MandatoryTopicKey, { tipo: string; duracion: string; objetivo: string }> = {
  incendio_evacuacion: {
    tipo: 'Emergencias',
    duracion: '1.5',
    objetivo: 'Capacitar en prevención de incendios, uso de extintores portátiles (IRAM 3517-2) y rol de evacuación ante emergencias.'
  },
  primeros_auxilios: {
    tipo: 'Primeros Auxilios',
    duracion: '2.0',
    objetivo: 'Entrenar al personal en respuesta inicial ante emergencias médicas, RCP básica, uso de DEA y control de hemorragias.'
  },
  epp: {
    tipo: 'Seguridad e Higiene',
    duracion: '1.0',
    objetivo: 'Instruir en selección, uso correcto, mantenimiento y reposición de Elementos de Protección Personal certificados (Res. SRT 299/11).'
  },
  electrico: {
    tipo: 'Riesgo Eléctrico',
    duracion: '2.0',
    objetivo: 'Capacitar en riesgos de choque y arco eléctrico, aplicación de las 5 Reglas de Oro y procedimiento de Bloqueo y Etiquetado (LOTO).'
  },
  ergonomia: {
    tipo: 'Ergonomía',
    duracion: '1.5',
    objetivo: 'Prevenir trastornos musculoesqueléticos mediante técnicas seguras de levantamiento manual de cargas, posturas y pausas activas (Res. SRT 886/15).'
  },
  quimico: {
    tipo: 'Sustancias Químicas',
    duracion: '1.5',
    objetivo: 'Capacitar en lectura de Fichas de Datos de Seguridad (FDS), etiquetado SGA/GHS, almacenamiento seguro y actuación ante derrames (Res. SRT 801/15).'
  }
};

/**
 * Construye un borrador pre-cargado para dictar una temática obligatoria faltante del Plan Anual SRT 905/15.
 */
export function buildTrainingDraftFromMandatoryTopic(
  topicKey: MandatoryTopicKey,
  defaults: { expositor?: string; matriculaExpositor?: string; empresa?: string; todayIso?: string } = {}
) {
  const topicDef = MANDATORY_TRAINING_TOPICS.find((t) => t.key === topicKey);
  const meta = TOPIC_CATEGORY_MAP[topicKey] || {
    tipo: 'Seguridad e Higiene',
    duracion: '1.5',
    objetivo: 'Capacitación obligatoria conforme Ley 19.587 y Res. SRT 905/15.'
  };

  return {
    tema: topicDef ? topicDef.title : 'Capacitación Obligatoria H&S',
    tipoCapacitacion: meta.tipo,
    duracion: meta.duracion,
    fecha: defaults.todayIso || new Date().toISOString().split('T')[0],
    expositor: defaults.expositor || '',
    matriculaExpositor: defaults.matriculaExpositor || '',
    empresa: defaults.empresa || '',
    objetivo: `${meta.objetivo}${topicDef ? ` (${topicDef.legalBasis})` : ''}`
  };
}

/**
 * Clona una capacitación existente para replicarla en otro turno/jornada con firmas y notas limpias.
 */
export function cloneTrainingForNewShift(training: any, todayIso?: string) {
  const today = todayIso || new Date().toISOString().split('T')[0];
  return {
    ...training,
    id: undefined,
    fecha: today,
    asistentes: [{ nombre: '', dni: '', puesto: '', nota: '', firma: '', showSignatureModal: false }],
    operatorSignature: '',
    signature: '',
    supervisorSignature: ''
  };
}

/**
 * Detecta asistentes desaprobados (nota numérica < minScore) y arma un borrador de Re-capacitación.
 */
export function buildRetrainingDraftForFailed(
  training: any,
  minScore: number = 7,
  todayIso?: string
): { failedCount: number; draft: any | null } {
  const asistentes: any[] = Array.isArray(training?.asistentes) ? training.asistentes : [];
  const failed = asistentes.filter((a) => {
    if (a?.nota === undefined || a?.nota === null || String(a.nota).trim() === '') return false;
    const numeric = Number(String(a.nota).replace(',', '.'));
    return !Number.isNaN(numeric) && numeric < minScore;
  });

  if (failed.length === 0) {
    return { failedCount: 0, draft: null };
  }

  const today = todayIso || new Date().toISOString().split('T')[0];
  const baseTema = String(training?.tema || 'Capacitación H&S').replace(/^\[Re-capacitación\]\s*/i, '');

  return {
    failedCount: failed.length,
    draft: {
      ...training,
      id: undefined,
      tema: `[Re-capacitación] ${baseTema}`,
      fecha: today,
      objetivo: `Refuerzo teórico-práctico y nueva evaluación de eficacia para personal que no alcanzó la nota mínima (${minScore}/10).`,
      asistentes: failed.map((a) => ({
        nombre: a.nombre || '',
        dni: a.dni || '',
        puesto: a.puesto || '',
        nota: '',
        firma: '',
        showSignatureModal: false
      })),
      operatorSignature: '',
      signature: '',
      supervisorSignature: ''
    }
  };
}

/**
 * Combina trabajadores del padrón de Aptitudes Médicas (ehs_medical_db) y nómina general (ehs_workers_roster).
 */
export function loadCombinedWorkersForTraining(): TrainingWorkerCandidate[] {
  const result: TrainingWorkerCandidate[] = [];
  const seen = new Set<string>();

  const pushWorker = (nombre: string, dni: string, puesto: string) => {
    const cleanName = (nombre || '').trim();
    const cleanDni = (dni || '').trim();
    const key = (cleanDni || cleanName).toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push({ nombre: cleanName, dni: cleanDni, puesto: (puesto || 'Operario').trim() });
  };

  try {
    const medicalRaw = localStorage.getItem('ehs_medical_db');
    if (medicalRaw) {
      const parsed = JSON.parse(medicalRaw);
      if (Array.isArray(parsed)) {
        for (const m of parsed) {
          pushWorker(m.workerName || m.name || m.nombre || '', m.dni || m.cuil || '', m.role || m.puesto || '');
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const rosterRaw = localStorage.getItem('ehs_workers_roster');
    if (rosterRaw) {
      const parsed = JSON.parse(rosterRaw);
      if (Array.isArray(parsed)) {
        for (const w of parsed) {
          pushWorker(w.nombre || w.name || '', w.dni || w.cuil || '', w.funcion || w.role || w.puesto || '');
        }
      }
    }
  } catch {
    // ignore
  }

  return result;
}
