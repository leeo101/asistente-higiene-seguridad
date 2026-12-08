import { describe, it, expect } from 'vitest';
import { enrichAdvisorResponse, PLATFORM_MODULES_CATALOG } from '../aiAdvisorEnricher';

describe('Asesor IA — Motor Enriquecedor Normativo y Formatos', () => {
  it('inyecta normativa de construcción (Dec. 911/96) cuando se selecciona el rubro construccion', () => {
    const res = enrichAdvisorResponse({}, 'Montaje de andamios y trabajo en altura', 'argentina', {
      sector: 'construccion',
      mode: 'completo'
    });
    expect(res.sector).toBe('construccion');
    expect(res.source).toBe('local-engine');
    expect(res.normativa.some((n: string) => n.includes('911/96'))).toBe(true);
    expect(res.modulosRecomendados.length).toBeGreaterThan(0);
  });

  it('adapta normativa base cuando el país seleccionado no es Argentina (ej. Chile)', () => {
    const res = enrichAdvisorResponse({}, 'Soldadura en taller metalúrgico', 'chile', {
      sector: 'industria',
      mode: 'completo'
    });
    expect(res.country).toBe('chile');
    expect(res.normativa.some((n: string) => n.includes('16.744'))).toBe(true);
    expect(res.normativa.some((n: string) => n.includes('594'))).toBe(true);
  });

  it('genera formato Guion Charla de 5 Minutos en modo charla y Checklist en modo campo', () => {
    const charla = enrichAdvisorResponse({}, 'Ingreso a espacio confinado', 'argentina', {
      mode: 'charla'
    });
    expect(charla.chatResponse).toContain('Charla de 5 Minutos');
    expect(charla.chatResponse).toContain('Pregunta de cierre');

    const campo = enrichAdvisorResponse({}, 'Ingreso a espacio confinado', 'argentina', {
      mode: 'campo'
    });
    expect(campo.chatResponse).toContain('Guía Rápida de Campo');
    expect(campo.chatResponse).toContain('Checklist inmediato');
  });

  it('detecta correctamente origen cloud-ai vs local-engine y no contiene LaTeX crudo en el catálogo', () => {
    const cloud = enrichAdvisorResponse(
      {
        task: 'Trabajo con tensión en tablero',
        riesgos: ['Arco eléctrico severo'],
        chatResponse: 'Respuesta extensa generada por la IA en la nube con recomendaciones detalladas.'
      },
      'Trabajo con tensión en tablero',
      'argentina'
    );
    expect(cloud.source).toBe('cloud-ai');

    const rawLatexFound = PLATFORM_MODULES_CATALOG.some((m) =>
      m.pasosGuia.some((p) => p.includes('$m^2$') || p.includes('$n ='))
    );
    expect(rawLatexFound).toBe(false);
  });
});
