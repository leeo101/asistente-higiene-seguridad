export interface SafetyKPIs {
  indiceFrecuencia: number; // IF = (Accidentes * 1.000.000) / Horas Hombre
  indiceGravedad: number;   // IG = (Días Perdidos * 1.000) / Horas Hombre (Oficial SRT/OIT)
  tasaIncidencia: number;   // II = (Accidentes * 1.000) / N° Trabajadores (Oficial SRT)
  daysWithoutAccidents: number;
  totalAccidents: number;
  totalDaysLost: number;
  totalWorkers: number;
  manHoursWorked: number;
  extinguishersComplianceRate: number;
  capasResolutionRate: number;
}

export function calculateExecutiveKPIs(params: {
  accidentsCount: number;
  daysLostCount: number;
  totalWorkersCount: number;
  workedHoursMonth?: number;
  lastAccidentDateStr?: string;
  extinguishersTotal?: number;
  extinguishersOperative?: number;
  capasTotal?: number;
  capasClosed?: number;
}): SafetyKPIs {
  const {
    accidentsCount = 0,
    daysLostCount = 0,
    totalWorkersCount = 50,
    workedHoursMonth,
    lastAccidentDateStr,
    extinguishersTotal = 0,
    extinguishersOperative = 0,
    capasTotal = 0,
    capasClosed = 0
  } = params;

  // Si no se especifican las horas trabajadas, estimar 170 hs por trabajador al mes
  const manHoursWorked = workedHoursMonth || (totalWorkersCount * 170);

  // Índice de Frecuencia (IF) = (Accidentes con Baja * 1.000.000) / Horas Hombre
  const IF = Number(((accidentsCount * 1000000) / (manHoursWorked || 1)).toFixed(2));

  // Índice de Gravedad (IG) = (Días Perdidos * 1.000) / Horas Hombre (Oficial SRT / OIT)
  const IG = Number(((daysLostCount * 1000) / (manHoursWorked || 1)).toFixed(2));

  // Índice de Incidencia (II) = (Accidentes * 1.000) / N° Trabajadores (Oficial SRT)
  const TI = Number(((accidentsCount * 1000) / (totalWorkersCount || 1)).toFixed(2));

  // Días sin accidentes (evita positivos falsos ante fechas futuras)
  let daysWithoutAccidents = accidentsCount > 0 ? 0 : 365;
  if (lastAccidentDateStr) {
    const lastDate = new Date(lastAccidentDateStr);
    const today = new Date();
    if (!isNaN(lastDate.getTime())) {
      const diffTime = today.getTime() - lastDate.getTime();
      daysWithoutAccidents = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    }
  }

  // Cumplimientos
  const extinguishersComplianceRate = extinguishersTotal > 0
    ? Math.round((extinguishersOperative / extinguishersTotal) * 100)
    : 100;

  const capasResolutionRate = capasTotal > 0
    ? Math.round((capasClosed / capasTotal) * 100)
    : 100;

  return {
    indiceFrecuencia: IF,
    indiceGravedad: IG,
    tasaIncidencia: TI,
    daysWithoutAccidents,
    totalAccidents: accidentsCount,
    totalDaysLost: daysLostCount,
    totalWorkers: totalWorkersCount,
    manHoursWorked,
    extinguishersComplianceRate,
    capasResolutionRate
  };
}
