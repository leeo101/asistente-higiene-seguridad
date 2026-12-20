
import React, { useState, useEffect } from 'react';
import { Newspaper, ChevronRight, ExternalLink, BellRing } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { safeHref } from '../utils/safeUrl';

const NEWS_BY_COUNTRY: Record<string, Array<{ id: number; title: string; description: string; date: string; tag: string; link: string }>> = {
  argentina: [
  {
    id: 1,
    title: "Res. SRT 30/2023 y 7/2024: Evaluación de Estrés por Calor",
    description: "Vigencia del protocolo de carga térmica con criterios ACGIH, apto médico específico y plan de aclimatación de 5 a 14 días.",
    date: "Vigente",
    tag: "Res. SRT 30/23",
    link: "https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-30-2023-387988/texto"
  },
  {
    id: 2,
    title: "Res. SRT 61/2023: Medidas de Seguridad para Trabajo en Altura",
    description: "Requisitos obligatorios de sistemas anticaídas certificados, puntos de anclaje, cálculo de distancia libre de caída y plan de rescate.",
    date: "Vigente",
    tag: "Res. SRT 61/23",
    link: "https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-61-2023-392567/texto"
  },
  {
    id: 3,
    title: "Res. SIyC 18/2025: Reglamento Técnico de Certificación de EPP",
    description: "Actualiza el régimen de certificación de Elementos de Protección Personal reconociendo normas IRAM e internacionales y el Marcado AR.",
    date: "Normativa",
    tag: "EPP / Res. 299/11",
    link: "https://www.argentina.gob.ar/srt"
  }],

  chile: [
  {
    id: 1,
    title: "D.S. N° 44 MINTRAB: Gestión Preventiva de Riesgos Laborales",
    description: "Reglamento que exige implementar el Sistema de Gestión de Seguridad y Salud en el Trabajo (SG-SST), matriz IPER y Comités Paritarios.",
    date: "Vigente",
    tag: "DS 44 / SUSESO",
    link: "https://www.suseso.gob.cl/"
  },
  {
    id: 2,
    title: "Protocolo CEAL-SM / SUSESO de Riesgos Psicosociales",
    description: "Evaluación y vigilancia obligatoria de factores de riesgo psicosocial laboral en todos los centros de trabajo.",
    date: "Protocolo",
    tag: "SUSESO",
    link: "https://www.suseso.gob.cl/"
  },
  {
    id: 3,
    title: "Compendio de Normas del Seguro Social Ley 16.744",
    description: "Directrices actualizadas de la SUSESO sobre calificación de accidentes, enfermedades profesionales y prevención.",
    date: "Actualidad",
    tag: "Ley 16.744",
    link: "https://www.suseso.gob.cl/"
  }],

  bolivia: [
  {
    id: 1,
    title: "Normas Técnicas de Seguridad (NTS 001 a 009)",
    description: "Cumplimiento obligatorio en iluminación, ruido, trabajo en altura, andamios, manipulación de escaleras y trabajos en caliente.",
    date: "Vigente",
    tag: "MIN TRABAJO",
    link: "https://www.mintrabajo.gob.bo/"
  },
  {
    id: 2,
    title: "Programas de Seguridad y Salud en el Trabajo (PSST)",
    description: "Exigencia de presentación y aprobación de programas preventivos conforme al D.L. 16.998.",
    date: "Prevención",
    tag: "DL 16.998",
    link: "https://www.mintrabajo.gob.bo/"
  }],

  paraguay: [
  {
    id: 1,
    title: "Reglamento General Técnico Dec. 14.390/92",
    description: "Disposiciones vigentes del MTESS sobre seguridad, higiene y medicina del trabajo en establecimientos industriales y comerciales.",
    date: "Vigente",
    tag: "MTESS",
    link: "https://www.mtess.gov.py/"
  },
  {
    id: 2,
    title: "Ley 5.804 del Sistema Nacional de Prevención de Riesgos Laborales",
    description: "Lineamientos para la gestión preventiva, comités internos y formación continua en seguridad laboral.",
    date: "Técnico",
    tag: "Ley 5.804",
    link: "https://www.mtess.gov.py/"
  }],

  uruguay: [
  {
    id: 1,
    title: "Decreto 125/014: Seguridad e Higiene en la Construcción",
    description: "Criterios de la IGTSS sobre andamios, trabajo en altura, excavaciones, instalaciones eléctricas y servicios preventivos.",
    date: "Vigente",
    tag: "IGTSS",
    link: "https://www.gub.uy/ministerio-trabajo-seguridad-social/"
  },
  {
    id: 2,
    title: "Decreto 406/88 y Decreto 291/007",
    description: "Reglamentación general de seguridad laboral e instancias de cooperación bipartita en salud y seguridad.",
    date: "Normativa",
    tag: "MTSS",
    link: "https://www.gub.uy/ministerio-trabajo-seguridad-social/"
  }],

  brasil: [
  {
    id: 1,
    title: "Actualización de la NR-01 (PGR) y Riesgos Psicosociales",
    description: "El MTE exige integrar formalmente los factores psicosociales dentro del Programa de Gerenciamento de Riscos (PGR).",
    date: "Urgente",
    tag: "MTE / NR-01",
    link: "https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/ctpp-nrs/normas-regulamentadoras-nrs"
  },
  {
    id: 2,
    title: "Fiscalización electrónica eSocial SST (S-2240)",
    description: "Mayor cruce de datos entre el inventario de riesgos del PGR y los eventos enviados al eSocial.",
    date: "Actualidad",
    tag: "eSocial SST",
    link: "https://www.gov.br/esocial/pt-br"
  }],

  mexico: [
  {
    id: 1,
    title: "Cumplimiento de NOM-037-STPS (Teletrabajo) y NOM-035",
    description: "La STPS refuerza las inspecciones extraordinarias sobre condiciones ergonómicas y factores de riesgo psicosocial.",
    date: "Urgente",
    tag: "STPS",
    link: "https://www.gob.mx/stps"
  },
  {
    id: 2,
    title: "Programa de Autogestión en Seguridad y Salud (PASST)",
    description: "Nuevos lineamientos para la evaluación integral de las Normas Oficiales Mexicanas en centros industriales.",
    date: "Actualidad",
    tag: "NOM-030-STPS",
    link: "https://www.gob.mx/stps"
  }],

  espana: [
  {
    id: 1,
    title: "Estrategia Española de Seguridad y Salud en el Trabajo",
    description: "El INSST actualiza guías técnicas sobre transición digital, ergonomía y exposición a agentes cancerígenos.",
    date: "Nuevo",
    tag: "INSST",
    link: "https://www.insst.es/"
  },
  {
    id: 2,
    title: "Campaña de la ITSS sobre Caídas de Altura y Maquinaria",
    description: "Refuerzo de actuaciones inspectoras conforme a la Ley 31/1995 y RD 1215/1997.",
    date: "Actualidad",
    tag: "ITSS",
    link: "https://www.mites.gob.es/itss/"
  }],

  usa_osha: [
  {
    id: 1,
    title: "OSHA National Emphasis Program: Heat & Fall Protection",
    description: "Increased federal inspections focusing on heat illness prevention and 29 CFR 1926 Subpart M fall protection.",
    date: "Urgent",
    tag: "OSHA 29 CFR",
    link: "https://www.osha.gov/"
  },
  {
    id: 2,
    title: "Electronic Injury and Illness Reporting (ITA)",
    description: "Establishments in high-hazard industries must submit Form 300A, 300, and 301 data electronically.",
    date: "Update",
    tag: "29 CFR 1904",
    link: "https://www.osha.gov/injuryreporting"
  }],

  iso_global: [
  {
    id: 1,
    title: "ISO 45001:2018 + Amd 1:2024 (Acción Climática en SST)",
    description: "La enmienda ISO incorpora la evaluación del cambio climático y estrés térmico dentro del contexto de la organización (Cláusulas 4.1 y 4.2).",
    date: "Global",
    tag: "ISO 45001",
    link: "https://www.iso.org/standard/63787.html"
  },
  {
    id: 2,
    title: "Directrices ISO 45003 sobre Salud Psicológica en el Trabajo",
    description: "Estándar global para la gestión de riesgos psicosociales dentro de un sistema de gestión de SST.",
    date: "Estándar",
    tag: "ISO 45003",
    link: "https://www.iso.org/standard/64283.html"
  }],

  generic: [
  {
    id: 1,
    title: "Tendencias Globales en Seguridad 4.0",
    description: "Cómo la IA y la digitalización en campo transforman la gestión preventiva y la trazabilidad documental.",
    date: "Tendencia",
    tag: "Innovación",
    link: "https://www.iso.org/standard/63787.html"
  },
  {
    id: 2,
    title: "Gestión de Riesgos Psicosociales (ISO 45003)",
    description: "Directrices internacionales para integrar la salud psicológica y el bienestar dentro del sistema de gestión de SST.",
    date: "Estándar",
    tag: "ISO 45003",
    link: "https://www.iso.org/standard/64283.html"
  }]

};

export default function NewsWidget() {
  const { selectedFramework } = useLanguage();
  const userCountry = (selectedFramework || 'argentina').toLowerCase().trim();
  const NEWS_ITEMS = NEWS_BY_COUNTRY[userCountry] || NEWS_BY_COUNTRY.generic;

  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    setCurrentIndex(0);
  }, [userCountry]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % NEWS_ITEMS.length);
    }, 8000); // Rotates every 8 seconds
    return () => clearInterval(timer);
  }, [NEWS_ITEMS.length]);

  const currentNews = NEWS_ITEMS[currentIndex] || NEWS_ITEMS[0];

  return (
    <div className="mt-[2rem]">
            <div className="flex justify-between items-center mb-[1rem] px-2">
                <h3 className="text-[1.1rem] font-[900] m-[0] tracking-wider flex items-center gap-[0.5rem]">
                    <BellRing size={20} color="#f59e0b" /> Novedades Normativas
                </h3>
            </div>

            <div className="card p-[1.5rem] bg-[linear-gradient(135deg,_var(--color-surface)_0%,_rgba(245,158,11,0.05)_100%)] border-[1.5px_solid_rgba(245,158,11,0.2)] relative overflow-[hidden]">





        
                <div className="flex gap-[1rem] items-start">
                    <div className="bg-[rgba(245,158,11,0.15)] text-[#f59e0b] p-[0.8rem] rounded-[12px] shrink-0">





            
                        <Newspaper size={24} />
                    </div>

                    <div className="flex-[1]">
                        <div className="flex items-center gap-[0.8rem] mb-[0.3rem] flex-wrap">
                            <span className="bg-[#f59e0b] text-[#fff] text-[0.65rem] font-[800] p-[0.2rem_0.6rem] rounded-[20px] uppercase">







                
                                {currentNews.tag}
                            </span>
                            <span className="text-[0.75rem] text-[var(--color-text-muted)] font-[600]">
                                {currentNews.date}
                            </span>
                        </div>

                        <h4 className="m-[0_0_0.5rem] text-[1.05rem] font-[800] text-[var(--color-text)]">
                            {currentNews.title}
                        </h4>

                        <p className="m-[0_0_1rem] text-[0.9rem] text-[var(--color-text-muted)] leading-tight">
                            {currentNews.description}
                        </p>

                        <a
              href={safeHref(currentNews.link)}
              target="_blank"
              rel="noopener noreferrer" className="inline-flex items-center gap-[0.3rem] text-[0.85rem] font-[700] text-[var(--color-primary)] no-underline">









              
                            Leer más <ExternalLink size={14} />
                        </a>
                    </div>
                </div>

                {/* Progress Indicators */}
                <div className="flex gap-[0.4rem] justify-center mt-[1.2rem]">
                    {NEWS_ITEMS.map((_, idx) =>
          <div
            key={idx}
            onClick={() => setCurrentIndex(idx)}
            style={{
              width: idx === currentIndex ? '16px' : '6px',


              background: idx === currentIndex ? '#f59e0b' : 'rgba(245,158,11,0.2)'


            }} className="h-[6px] rounded-[4px] transition-[all_0.3s_ease] cursor-pointer" />

          )}
                </div>
            </div>
        </div>);

}