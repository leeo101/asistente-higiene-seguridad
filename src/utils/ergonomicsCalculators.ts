/**
  Calculadoras Ergonométricas Avanzadas (Res. SRT 886/15)
  - Ecuación de NIOSH para Levantamiento Manual de Cargas
  - Evaluación RULA (Rapid Upper Limb Assessment)
  - Evaluación REBA (Rapid Entire Body Assessment)
 */

export interface NIOSHInput {
  loadWeightKg: number;           // Peso de la carga en kg
  horizontalDistanceCm: number;    // Distancia horizontal H (cm)
  verticalDistanceCm: number;      // Distancia vertical V (cm)
  verticalTravelCm: number;        // Desplazamiento D (cm)
  asymmetryAngleDeg: number;       // Ángulo de asimetría A (grados)
  frequencyLiftsPerMin: number;    // Frecuencia (levantamientos/min)
  durationHours: number;           // Duración (1, 2 o 8 hs)
  couplingQuality: 'Buena' | 'Regular' | 'Mala'; // Agarre
}

export interface NIOSHResult {
  rwlKg: number;                   // Límite de Peso Recomendado (Recommended Weight Limit)
  liftingIndex: number;            // Índice de Levantamiento (LI = Peso / RWL)
  riskLevel: 'Bajo (Aceptable)' | 'Moderado (Incrementado)' | 'Alto (Peligroso)';
  multipliers: {
    HM: number; // Factor Distancia Horizontal
    VM: number; // Factor Altura Vertical
    DM: number; // Factor Desplazamiento
    AM: number; // Factor Asimetría
    FM: number; // Factor Frecuencia
    CM: number; // Factor Agarre
  };
  recommendations: string[];
}

/**
  Calcula el Límite de Peso Recomendado (RWL) y el Índice de Levantamiento (LI) de NIOSH
 */
export function calculateNIOSH(input: NIOSHInput): NIOSHResult {
  const LC = 25; // Carga Constante Res. SRT 886/15 (25 kg)

  // HM = 25 / H
  const H = Math.max(input.horizontalDistanceCm, 25);
  const HM = Number(Math.min(25 / H, 1.0).toFixed(2));

  // VM = 1 - 0.003 * |V - 75|
  const V = input.verticalDistanceCm;
  const VM = Number(Math.max(1 - 0.003 * Math.abs(V - 75), 0).toFixed(2));

  // DM = 0.82 + 4.5 / D
  const D = Math.max(input.verticalTravelCm, 25);
  const DM = Number(Math.min(0.82 + 4.5 / D, 1.0).toFixed(2));

  // AM = 1 - 0.0032 * A
  const A = input.asymmetryAngleDeg;
  const AM = Number(Math.max(1 - 0.0032 * A, 0).toFixed(2));

  // FM (Factor Frecuencia considerando frecuencia, duración y altura V < 75 vs >= 75 cm - Tabla NIOSH)
  const f = input.frequencyLiftsPerMin;
  const dur = input.durationHours || 1;
  const isLowV = V < 75;
  let FM = 1.0;
  if (dur <= 1) {
    if (f >= 12) FM = isLowV ? 0.37 : 0.45;
    else if (f >= 8) FM = isLowV ? 0.60 : 0.65;
    else if (f >= 5) FM = 0.80;
    else if (f >= 2) FM = 0.91;
    else if (f >= 0.5) FM = 0.97;
  } else if (dur <= 2) {
    if (f >= 10) FM = isLowV ? 0.22 : 0.30;
    else if (f >= 6) FM = 0.50;
    else if (f >= 3) FM = 0.79;
    else if (f >= 1) FM = 0.88;
    else if (f >= 0.5) FM = 0.92;
  } else {
    // 2 a 8 hs
    if (f >= 8) FM = isLowV ? 0.18 : 0.23;
    else if (f >= 5) FM = 0.35;
    else if (f >= 2) FM = 0.65;
    else if (f >= 1) FM = 0.75;
    else if (f >= 0.5) FM = 0.81;
  }

  // CM (Factor de Agarre según calidad y altura V < 75 vs >= 75 cm - Tabla NIOSH)
  let CM = 1.0;
  if (input.couplingQuality === 'Regular') CM = isLowV ? 0.95 : 1.0;
  if (input.couplingQuality === 'Mala') CM = 0.90;

  // RWL = LC * HM * VM * DM * AM * FM * CM
  const rwlKg = Number((LC * HM * VM * DM * AM * FM * CM).toFixed(2));
  const liftingIndex = Number((input.loadWeightKg / (rwlKg || 1)).toFixed(2));

  let riskLevel: NIOSHResult['riskLevel'] = 'Bajo (Aceptable)';
  const recommendations: string[] = [];

  if (liftingIndex > 3.0) {
    riskLevel = 'Alto (Peligroso)';
    recommendations.push('El Índice de Levantamiento supera 3.0. Riesgo crítico de lesión lumbar. Se requiere asistencia mecánica inmediata (elevador, montacargas).');
  } else if (liftingIndex > 1.0) {
    riskLevel = 'Moderado (Incrementado)';
    recommendations.push('El Índice de Levantamiento supera 1.0. Reducir la distancia horizontal, fraccionar la carga o utilizar levantamiento en equipo.');
  } else {
    recommendations.push('Condiciones de levantamiento dentro de límites biomecánicos seguros.');
  }

  return {
    rwlKg,
    liftingIndex,
    riskLevel,
    multipliers: { HM, VM, DM, AM, FM, CM },
    recommendations
  };
}

// ── Evaluación Postural REBA (Rapid Entire Body Assessment - Planilla 2.F Res. SRT 886/15) ──
export interface REBAInput {
  trunkScore: 1 | 2 | 3 | 4 | 5;      // 1: erguido, 2: 0-20°, 3: 20-60°, 4: >60° (+1 torsión/inclinación)
  neckScore: 1 | 2 | 3;               // 1: 0-20°, 2: >20° (+1 torsión/inclinación)
  legsScore: 1 | 2 | 3 | 4;           // 1: soporte bilateral, 2: unilateral/inestable (+1/+2 flexión rodillas)
  loadScore: 0 | 1 | 2 | 3;           // 0: <5 kg, 1: 5-10 kg, 2: >10 kg (+1 fuerza brusca)
  upperArmScore: 1 | 2 | 3 | 4 | 5 | 6; // Brazo
  lowerArmScore: 1 | 2;               // Antebrazo (1: 60-100°, 2: <60° o >100°)
  wristScore: 1 | 2 | 3;              // Muñeca
  couplingScore: 0 | 1 | 2 | 3;       // 0: bueno, 1: regular, 2: malo, 3: inaceptable
  activityScore: 0 | 1 | 2 | 3;       // +1 estática >1min, +1 repetitiva >4/min, +1 cambios bruscos
}

export interface REBAResult {
  scoreA: number;
  scoreB: number;
  scoreC: number;
  finalScore: number;
  actionLevel: 0 | 1 | 2 | 3 | 4;
  riskLevel: 'Inapreciable' | 'Bajo' | 'Medio' | 'Alto' | 'Muy Alto';
  actionRequired: string;
}

const REBA_TABLE_A: number[][][] = [
  // trunk 1..5 -> neck 1..3 -> legs 1..4
  [[1, 2, 3, 4], [1, 2, 3, 4], [3, 3, 5, 6]],
  [[2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7]],
  [[2, 4, 5, 6], [4, 5, 6, 7], [5, 6, 7, 8]],
  [[3, 5, 6, 7], [5, 6, 7, 8], [6, 7, 8, 9]],
  [[4, 6, 7, 8], [6, 7, 8, 9], [7, 8, 9, 9]]
];

const REBA_TABLE_B: number[][][] = [
  // upperArm 1..6 -> lowerArm 1..2 -> wrist 1..3
  [[1, 2, 2], [1, 2, 3]],
  [[1, 2, 3], [2, 3, 4]],
  [[3, 4, 5], [4, 5, 5]],
  [[4, 5, 5], [5, 6, 7]],
  [[6, 7, 8], [7, 8, 8]],
  [[7, 8, 8], [8, 9, 9]]
];

const REBA_TABLE_C: number[][] = [
  [1, 1, 1, 2, 3, 3, 4, 5, 6, 7, 7, 7],
  [1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8],
  [2, 3, 3, 3, 4, 5, 6, 7, 7, 8, 8, 8],
  [3, 4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9],
  [4, 4, 4, 5, 6, 7, 8, 8, 9, 9, 9, 9],
  [6, 6, 6, 7, 8, 8, 9, 9, 10, 10, 10, 10],
  [7, 7, 7, 8, 9, 9, 9, 10, 10, 11, 11, 11],
  [8, 8, 8, 9, 10, 10, 10, 10, 10, 11, 11, 11],
  [9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12],
  [10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12, 12],
  [11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12],
  [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12]
];

export function calculateREBA(input: REBAInput): REBAResult {
  const tIdx = Math.min(Math.max(input.trunkScore, 1), 5) - 1;
  const nIdx = Math.min(Math.max(input.neckScore, 1), 3) - 1;
  const lIdx = Math.min(Math.max(input.legsScore, 1), 4) - 1;
  const baseA = REBA_TABLE_A[tIdx][nIdx][lIdx];
  const scoreA = baseA + Math.min(Math.max(input.loadScore, 0), 3);

  const uaIdx = Math.min(Math.max(input.upperArmScore, 1), 6) - 1;
  const laIdx = Math.min(Math.max(input.lowerArmScore, 1), 2) - 1;
  const wIdx = Math.min(Math.max(input.wristScore, 1), 3) - 1;
  const baseB = REBA_TABLE_B[uaIdx][laIdx][wIdx];
  const scoreB = baseB + Math.min(Math.max(input.couplingScore, 0), 3);

  const rowC = Math.min(Math.max(scoreA, 1), 12) - 1;
  const colC = Math.min(Math.max(scoreB, 1), 12) - 1;
  const scoreC = REBA_TABLE_C[rowC][colC];
  const finalScore = Math.min(15, scoreC + Math.min(Math.max(input.activityScore, 0), 3));

  if (finalScore <= 1) {
    return { scoreA, scoreB, scoreC, finalScore, actionLevel: 0, riskLevel: 'Inapreciable', actionRequired: 'No es necesaria actuación.' };
  }
  if (finalScore <= 3) {
    return { scoreA, scoreB, scoreC, finalScore, actionLevel: 1, riskLevel: 'Bajo', actionRequired: 'Puede ser necesaria la actuación preventiva.' };
  }
  if (finalScore <= 7) {
    return { scoreA, scoreB, scoreC, finalScore, actionLevel: 2, riskLevel: 'Medio', actionRequired: 'Es necesaria la actuación (Planilla 3 Res. SRT 886/15).' };
  }
  if (finalScore <= 10) {
    return { scoreA, scoreB, scoreC, finalScore, actionLevel: 3, riskLevel: 'Alto', actionRequired: 'Es necesaria la actuación cuanto antes (rediseño del puesto).' };
  }
  return { scoreA, scoreB, scoreC, finalScore, actionLevel: 4, riskLevel: 'Muy Alto', actionRequired: 'Actuación INMEDIATA obligatoria para eliminar postura forzada.' };
}
