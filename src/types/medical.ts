/**
 * Tipos e interfaces para el Módulo de Aptitudes Médicas Laborales
 * Resolución S.R.T. N° 37/2010 (Exámenes Médicos en Salud) y Ley N° 19.587
 */

export type MedicalExamType = 
  | 'preocupacional'        // Art. 2° Examen Preocupacional o de Ingreso
  | 'periodico'             // Art. 3° Examen Periódico de Salud Ocupacional (ESOP)
  | 'transferencia'         // Art. 4° Previo a una Transferencia de Actividad
  | 'ausencia_prolongada'   // Art. 5° Posterior a Ausencias Prolongadas
  | 'egreso';               // Art. 6° De Egreso o Terminación de la Relación Laboral

export type MedicalFitnessVerdict = 
  | 'apto'                      // Apto sin restricciones ni preexistencias
  | 'apto_con_preexistencias'   // Apto con patologías preexistentes registradas ante la ART
  | 'apto_con_restricciones'    // Apto con limitaciones operativas para ciertas tareas
  | 'no_apto'                   // No reúne las condiciones psicofísicas requeridas
  | 'no_apto_temporario';       // Cuadro agudo reversible que posterga el dictamen final

export type HighRiskClearanceState = 'si' | 'no' | 'na' | boolean;

export interface HighRiskClearance {
  allowHeight: HighRiskClearanceState;         // Habilitado para Trabajo en Altura (> 2 m - Res. SRT 61/23)
  allowConfined: HighRiskClearanceState;       // Habilitado para Espacios Confinados (Res. SRT 953/10)
  allowMachinery: HighRiskClearanceState;      // Habilitado para Autoelevadores / Maquinaria Pesada / Clark (Dec. 351/79)
  allowElectrical: HighRiskClearanceState;     // Habilitado para Trabajos con Tensión / Riesgo Eléctrico (Dec. 351/79 Cap. 14)
  allowNightShift?: HighRiskClearanceState;    // Habilitado para Turnos Nocturnos y Trabajo Solitario
}

/**
 * Normaliza el estado de habilitación de tareas de alto riesgo a 'si' | 'no' | 'na'.
 * Para registros legados booleanos: `true` -> 'si'; `false` -> 'no' si hay dictamen no_apto o con restricciones, si no 'na'.
 */
export function normalizeClearanceState(
  value: HighRiskClearanceState | undefined | null,
  verdict?: string
): 'si' | 'no' | 'na' {
  if (value === 'si' || value === true) return 'si';
  if (value === 'no') return 'no';
  if (value === 'na' || value === undefined || value === null) return 'na';
  // Legacy boolean false: solo marcar NO HABILITADO si el dictamen indica no apto o restricciones
  if (verdict === 'no_apto' || verdict === 'no_apto_temporario' || verdict === 'apto_con_restricciones') {
    return 'no';
  }
  return 'na';
}

export interface MedicalRecord extends HighRiskClearance {
  id: string;
  companyId?: string;           // Vinculación con empresa activa
  workerName: string;
  dni: string;                  // DNI o CUIL
  jobTitle: string;             // Puesto de trabajo / Tarea
  company: string;              // Razón social patronal
  cuitEmpresa?: string;         // CUIT del empleador
  artNombre?: string;           // ART aseguradora
  examType: MedicalExamType;
  examDate: string;             // Fecha de realización del examen
  expirationDate: string;       // Fecha de vencimiento de la aptitud
  result: MedicalFitnessVerdict;
  clinic: string;               // Centro evaluador / Clínica laboral
  doctor: string;               // Médico evaluador otorgante
  doctorLicense?: string;       // Matrícula nacional o provincial del médico laboral
  notes?: string;               // Observaciones generales del informe
  preexistencias?: string;      // Patologías preexistentes asentadas (para deslinde ART)
  restricciones?: string;       // Restricciones operativas específicas indicadas
  estudiosRealizados?: string[]; // Batería de estudios (Rx Tórax, ECG, Espirometría, etc.)
  certificateAttachment?: string; // Foto/escaneo del certificado médico original (base64)
  operatorSignature?: string;   // Firma digital del trabajador notificado (opcional en campo)
  supervisorSignature?: string; // Firma digital del médico evaluador laboral (opcional)
  professionalSignature?: string; // Firma digitalizada del profesional H&S
  professionalStamp?: string;   // Sello digitalizado del profesional H&S
  professionalName?: string;    // Nombre del profesional H&S
  professionalLicense?: string; // Matrícula del profesional H&S
  professionalTitle?: string;   // Título / Profesión del profesional H&S
  showSignatures?: {
    operator: boolean;
    supervisor: boolean;
    professional: boolean;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface MedicalEvaluationResult {
  isExpired: boolean;
  daysUntilExpiration: number;
  urgencyStatus: 'vigente' | 'por_vencer' | 'vencido';
  isFitForTask: boolean;
  verdictLabel: string;
  requiresImmediateAction: boolean;
  alerts: string[];
  recommendations: string[];
}
