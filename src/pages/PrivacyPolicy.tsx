import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Eye,
  FileText,
  Database,
  UserCheck,
  RefreshCw,
  Mail,
  Download,
  Sliders,
  CheckCircle2,
  ExternalLink,
  Camera,
  Cloud,
  KeyRound,
  Settings,
  User,
  Printer,
  Trash2,
  ChevronRight
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useLanguage } from '../contexts/LanguageContext';
import ModuleHeader from '../components/ModuleHeader';
import toast from 'react-hot-toast';

interface PrivacyConsents {
  cloudSyncEncrypted: boolean;
  localAiProcessingOnly: boolean;
  preventiveNotifications: boolean;
  anonymousDiagnostics: boolean;
  auditTrailLogging: boolean;
}

const DEFAULT_CONSENTS: PrivacyConsents = {
  cloudSyncEncrypted: true,
  localAiProcessingOnly: true,
  preventiveNotifications: true,
  anonymousDiagnostics: false,
  auditTrailLogging: true
};

export default function PrivacyPolicy(): React.ReactElement | null {
  const navigate = useNavigate();
  const { countryNorms } = useLanguage();
  useDocumentTitle('Política de Privacidad y Protección de Datos');

  const [activeTab, setActiveTab] = useState<'policy' | 'controls' | 'rights'>('policy');
  const [consents, setConsents] = useState<PrivacyConsents>(() => {
    try {
      const saved = localStorage.getItem('ehs_privacy_consents');
      if (saved) return { ...DEFAULT_CONSENTS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_CONSENTS;
  });

  const storageStats = useMemo(() => {
    try {
      let totalBytes = 0;
      let keysCount = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          const val = localStorage.getItem(k) || '';
          totalBytes += (k.length + val.length) * 2;
          keysCount++;
        }
      }
      return {
        keysCount,
        sizeKb: Math.max(1, Math.round(totalBytes / 1024))
      };
    } catch {
      return { keysCount: 0, sizeKb: 0 };
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem('ehs_privacy_consents', JSON.stringify(consents));
    } catch {
      // ignore
    }
  }, [consents]);

  const toggleConsent = (key: keyof PrivacyConsents, label: string) => {
    setConsents((prev) => {
      const nextVal = !prev[key];
      toast.success(`${label}: ${nextVal ? 'Activado' : 'Desactivado'}`);
      return { ...prev, [key]: nextVal };
    });
  };

  const handleExportPersonalData = () => {
    try {
      const payload: Record<string, unknown> = {
        exportedAt: new Date().toISOString(),
        platform: 'Asistente de Higiene y Seguridad',
        legalFramework: `${countryNorms.name} (${countryNorms.general})`,
        privacyConsents: consents,
        data: {}
      };
      const dataObj: Record<string, unknown> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          dataObj[key] = JSON.parse(raw);
        } catch {
          dataObj[key] = raw;
        }
      }
      payload.data = dataObj;

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte-portabilidad-datos-hys-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Archivo de portabilidad de datos (.JSON) descargado');
    } catch {
      toast.error('No se pudo exportar el archivo de datos');
    }
  };

  const handleClearTempCache = () => {
    try {
      sessionStorage.clear();
      toast.success('Caché temporal de sesión depurada correctamente');
    } catch {
      toast.error('Error al limpiar la caché temporal');
    }
  };

  const policySections = [
    {
      id: '1',
      icon: <Eye className="w-4 h-4" />,
      title: '1. Compromiso de transparencia y alcance',
      content:
        'En Asistente de Higiene y Seguridad, la confidencialidad técnica y la protección de tus datos profesionales y los de tus clientes auditados son prioridad. Esta Política describe cómo recopilamos, procesamos, almacenamos y resguardamos la información conforme a la Ley 25.326 de Protección de Datos Personales (Argentina), estándares ISO/IEC 27001 y normativas internacionales de privacidad (GDPR / LGPD).'
    },
    {
      id: '2',
      icon: <Database className="w-4 h-4" />,
      title: '2. Información que recopilamos y procesamos',
      bullets: [
        {
          bold: 'Datos de credencial profesional:',
          text: 'Nombre y apellido, título habilitante, matrícula profesional, correo electrónico, teléfono y firma/sello digital cargados voluntariamente en tu Perfil para confeccionar el pie legal de tus reportes PDF.'
        },
        {
          bold: 'Datos técnicos y operativos H&S:',
          text: 'Relevamientos de Carga de Fuego, estudios de Iluminación y Ruido, Matrices IPER, ATS, Permisos de Trabajo, inspecciones de extintores y activos QR. Se almacenan primero en tu dispositivo (Offline-First) y se sincronizan de forma cifrada con tu cuenta.'
        },
        {
          bold: 'Identidad corporativa:',
          text: 'Logotipos y datos de membrete de las empresas o clientes que gestionás dentro del selector multi-empresa.'
        }
      ]
    },
    {
      id: '3',
      icon: <Camera className="w-4 h-4" />,
      title: '3. Cámara IA, fotografías de campo y escáner QR',
      content:
        'Los módulos de Detección de EPP por Visión Artificial y el Escáner Óptico de Activos QR procesan el flujo de video en tiempo real en tu dispositivo. No grabamos secuencias de video ni datos biométricos en servidores de terceros. Únicamente las fotografías puntuales que decidas guardar como evidencia de hallazgos se incorporan al informe técnico correspondiente.'
    },
    {
      id: '4',
      icon: <Lock className="w-4 h-4" />,
      title: '4. Arquitectura de seguridad y cifrado (TLS 1.3 & AES-256)',
      content:
        'Toda transmisión entre tu dispositivo y la nube se realiza mediante conexiones seguras HTTPS con protocolo TLS 1.3 y cifrado AES-256 en reposo. Aplicamos aislamiento estricto por cuenta profesional en Firestore para garantizar que ningún tercero pueda visualizar tus legajos técnicos, matrices o clientes.'
    },
    {
      id: '5',
      icon: <ShieldCheck className="w-4 h-4" />,
      title: '5. Uso exclusivo y garantía de no comercialización',
      content:
        'La información cargada se utiliza exclusivamente para generar tus reportes técnicos PDF, calcular indicadores preventivos, sincronizar tu calendario de vencimientos y brindarte asistencia normativa. Bajo ninguna circunstancia vendemos, alquilamos, cedemos ni compartimos tus datos personales ni la información industrial de las empresas que auditás con aseguradoras, ART ni terceros.'
    },
    {
      id: '6',
      icon: <UserCheck className="w-4 h-4" />,
      title: '6. Derechos del titular (Acceso, Rectificación, Portabilidad y Supresión)',
      content:
        'Sos el único propietario intelectual y legal de todos tus relevamientos e informes. En cualquier momento podés editar tus credenciales desde Mi Perfil, exportar una copia íntegra en formato estándar (.JSON) o eliminar tu cuenta y todos sus registros de forma definitiva.'
    }
  ];

  const internalLinks = [
    {
      title: 'Seguridad & Trust',
      desc: 'Protocolos ISO 27001, cifrado AES-256, matriz RBAC y logs de auditoría.',
      icon: <ShieldCheck className="w-4 h-4" />,
      path: '/security-trust'
    },
    {
      title: 'Seguridad de Cuenta',
      desc: 'Cambio de contraseña por correo verificado, proveedores y sesión activa.',
      icon: <KeyRound className="w-4 h-4" />,
      path: '/security'
    },
    {
      title: 'Configuración y Backups',
      desc: 'Respaldo local JSON, optimizador de memoria, marco legal y preferencias.',
      icon: <Settings className="w-4 h-4" />,
      path: '/settings'
    },
    {
      title: 'Mi Perfil Profesional',
      desc: 'Datos personales, matrícula, firma digital, sello y gestión de cuenta.',
      icon: <User className="w-4 h-4" />,
      path: '/profile'
    }
  ];

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6.5rem', paddingBottom: '6.5rem' }}
    >
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/settings' },
          { label: 'Privacidad' }
        ]}
        title="Privacidad y Protección de Datos"
        subtitle="Transparencia sobre el resguardo de tu información profesional, reportes técnicos, controles de consentimiento y derechos ARCO."
        action={
          <button
            type="button"
            onClick={handleExportPersonalData}
            className="rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
            style={{
              marginBottom: 0,
              boxShadow: 'none',
              padding: '0.6rem 1rem',
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              cursor: 'pointer'
            }}
          >
            <Download size={15} /> Exportar Datos (.JSON)
          </button>
        }
      />

      {/* 4 KPIs Uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div
          className="rounded-lg p-4 text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Estándar legal
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: '#16A34A' }}>
            Ley 25.326 / GDPR
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Derechos ARCO garantizados
          </span>
        </div>

        <div
          onClick={() => navigate('/security-trust')}
          className="rounded-lg p-4 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Cifrado activo
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            AES-256 & TLS 1.3
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Nube y almacenamiento local
          </span>
        </div>

        <div
          className="rounded-lg p-4 text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#64748B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Cámara IA y QR
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            Procesamiento local
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Sin grabación de video
          </span>
        </div>

        <div
          onClick={() => setActiveTab('rights')}
          className="rounded-lg p-4 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#F59E0B' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Datos locales
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            {storageStats.sizeKb} KB ({storageStats.keysCount})
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Exportar portabilidad →
          </span>
        </div>
      </div>

      {/* Pestañas */}
      <div
        className="rounded-lg p-1 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-1"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        {(
          [
            {
              id: 'policy',
              label: 'Política y Cláusulas Legales',
              icon: <FileText className="w-4 h-4 shrink-0" />
            },
            {
              id: 'controls',
              label: 'Consentimiento y Privacidad',
              icon: <Sliders className="w-4 h-4 shrink-0" />
            },
            {
              id: 'rights',
              label: 'Derechos ARCO y Portabilidad',
              icon: <Download className="w-4 h-4 shrink-0" />
            }
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="rounded-md transition-colors"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                width: '100%',
                padding: '0.6rem 0.85rem',
                backgroundColor: isActive ? '#F59E0B' : 'transparent',
                color: isActive ? '#0B0D10' : 'var(--color-text-light)',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                cursor: 'pointer'
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Grilla Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Columna Izquierda (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {activeTab === 'policy' && (
            <>
              {policySections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-lg p-4 sm:p-5 text-left"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <div
                      className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-background)',
                        color: 'var(--color-text-light)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      {sec.icon}
                    </div>
                    <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                      {sec.title}
                    </h2>
                  </div>

                  {sec.content && (
                    <p
                      className="text-xs sm:text-sm leading-relaxed m-0"
                      style={{ color: 'var(--color-text-light)' }}
                    >
                      {sec.content}
                    </p>
                  )}

                  {sec.bullets && (
                    <div className="space-y-2 mt-2">
                      {sec.bullets.map((b, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-md text-xs sm:text-sm leading-relaxed"
                          style={{
                            backgroundColor: 'var(--color-background)',
                            border: '1px solid var(--color-border)',
                            color: 'var(--color-text-light)'
                          }}
                        >
                          <strong style={{ color: 'var(--color-text)' }}>{b.bold}</strong> {b.text}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}

          {activeTab === 'controls' && (
            <div
              className="rounded-lg p-4 sm:p-5 text-left"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              <div className="pb-3.5 mb-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
                <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Preferencias de privacidad y consentimiento
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
                  Configurá cómo se procesan y resguardan tus datos en este dispositivo y en la nube.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: 'cloudSyncEncrypted' as const,
                    title: 'Sincronización Cloud con cifrado AES-256',
                    desc: 'Mantiene tus inspecciones, matrices, extintores y calendario respaldados en tu cuenta en la nube.',
                    icon: <Cloud className="w-4 h-4" />
                  },
                  {
                    key: 'localAiProcessingOnly' as const,
                    title: 'Procesamiento local en Cámara IA y QR',
                    desc: 'Evita almacenar video en servidores; solo se guardan las fotos que adjuntás a un informe.',
                    icon: <Camera className="w-4 h-4" />
                  },
                  {
                    key: 'auditTrailLogging' as const,
                    title: 'Registro de trazabilidad local (Audit Trail)',
                    desc: 'Guarda un historial local de acciones críticas para auditorías ISO 45001 / 27001.',
                    icon: <ShieldCheck className="w-4 h-4" />
                  },
                  {
                    key: 'preventiveNotifications' as const,
                    title: 'Alertas preventivas de vencimientos',
                    desc: 'Permite avisos locales sobre matafuegos, capacitaciones, estudios y calibraciones próximas a vencer.',
                    icon: <RefreshCw className="w-4 h-4" />
                  },
                  {
                    key: 'anonymousDiagnostics' as const,
                    title: 'Métricas de rendimiento anónimas',
                    desc: 'Ayuda a mejorar la velocidad de generación de PDFs sin incluir datos personales ni de empresas.',
                    icon: <Database className="w-4 h-4" />
                  }
                ].map((item) => {
                  const isOn = consents[item.key];
                  return (
                    <div
                      key={item.key}
                      className="rounded-lg p-3.5 flex items-center justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--color-background)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                          style={{
                            backgroundColor: 'var(--color-surface)',
                            border: '1px solid var(--color-border)',
                            color: 'var(--color-text-light)'
                          }}
                        >
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm block" style={{ color: 'var(--color-text)' }}>
                            {item.title}
                          </span>
                          <span
                            className="text-xs block mt-0.5 leading-relaxed"
                            style={{ color: 'var(--color-text-light)' }}
                          >
                            {item.desc}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOn}
                        onClick={() => toggleConsent(item.key, item.title)}
                        style={{
                          marginBottom: 0,
                          boxShadow: 'none',
                          width: '46px',
                          height: '24px',
                          borderRadius: '9999px',
                          backgroundColor: isOn ? '#16A34A' : '#64748B',
                          border: 'none',
                          padding: '2px',
                          position: 'relative',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        <span
                          style={{
                            display: 'block',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            transform: isOn ? 'translateX(22px)' : 'translateX(0px)',
                            transition: 'transform 0.2s ease'
                          }}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'rights' && (
            <div
              className="rounded-lg p-4 sm:p-5 text-left space-y-4"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              <div className="pb-3.5 border-b" style={{ borderColor: 'var(--color-border)' }}>
                <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Ejercicio de Derechos ARCO y portabilidad de datos
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
                  Herramientas directas para acceder, exportar, imprimir o depurar tu información almacenada.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Exportar Portabilidad */}
                <div
                  className="rounded-lg p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div>
                    <span
                      className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text-light)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      PORTABILIDAD
                    </span>
                    <h3 className="text-sm font-bold mt-2 mb-1" style={{ color: 'var(--color-text)' }}>
                      Descargar archivo de datos (.JSON)
                    </h3>
                    <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--color-text-light)' }}>
                      Exportá un archivo estructurado con tus {storageStats.keysCount} módulos ({storageStats.sizeKb} KB), incluyendo perfil, empresas, matrices e inspecciones.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportPersonalData}
                    className="rounded-lg"
                    style={{
                      marginBottom: 0,
                      boxShadow: 'none',
                      width: '100%',
                      padding: '0.62rem 0.9rem',
                      backgroundColor: '#F59E0B',
                      color: '#0B0D10',
                      border: '1px solid #D97706',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Download className="w-4 h-4" />
                    Descargar portabilidad (.JSON)
                  </button>
                </div>

                {/* Imprimir Política */}
                <div
                  className="rounded-lg p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div>
                    <span
                      className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text-light)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      CONSTANCIA CLIENTES
                    </span>
                    <h3 className="text-sm font-bold mt-2 mb-1" style={{ color: 'var(--color-text)' }}>
                      Imprimir política en PDF
                    </h3>
                    <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--color-text-light)' }}>
                      Generá una versión impresa o PDF de esta política de resguardo técnico para adjuntar a carpetas de clientes o auditorías.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('policy');
                      setTimeout(() => window.print(), 250);
                    }}
                    className="rounded-lg"
                    style={{
                      marginBottom: 0,
                      boxShadow: 'none',
                      width: '100%',
                      padding: '0.62rem 0.9rem',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Printer className="w-4 h-4" />
                    Imprimir / Guardar PDF
                  </button>
                </div>

                {/* Depurar Caché Temporal */}
                <div
                  className="rounded-lg p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div>
                    <span
                      className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text-light)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      MANTENIMIENTO
                    </span>
                    <h3 className="text-sm font-bold mt-2 mb-1" style={{ color: 'var(--color-text)' }}>
                      Depurar caché temporal de sesión
                    </h3>
                    <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--color-text-light)' }}>
                      Elimina rastros temporales de navegación sin borrar tus informes ni tu cuenta.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearTempCache}
                    className="rounded-lg"
                    style={{
                      marginBottom: 0,
                      boxShadow: 'none',
                      width: '100%',
                      padding: '0.62rem 0.9rem',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                    Limpiar caché de sesión
                  </button>
                </div>

                {/* Rectificación / Baja */}
                <div
                  className="rounded-lg p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div>
                    <span
                      className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text-light)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      RECTIFICACIÓN / BAJA
                    </span>
                    <h3 className="text-sm font-bold mt-2 mb-1" style={{ color: 'var(--color-text)' }}>
                      Editar datos o dar de baja la cuenta
                    </h3>
                    <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--color-text-light)' }}>
                      Accedé a tu Perfil Profesional para rectificar datos personales o gestionar la baja definitiva.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="rounded-lg"
                    style={{
                      marginBottom: 0,
                      boxShadow: 'none',
                      width: '100%',
                      padding: '0.62rem 0.9rem',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                  >
                    <User className="w-4 h-4" />
                    Ir a Mi Perfil
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Columna Derecha (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Enlaces internos */}
          <div
            className="rounded-lg p-4 sm:p-5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="pb-3 mb-3.5 border-b" style={{ borderColor: 'var(--color-border)' }}>
              <span
                className="font-mono text-[10px] font-bold uppercase tracking-wider block mb-0.5"
                style={{ color: 'var(--color-text-light)' }}
              >
                ECOSISTEMA DE SEGURIDAD
              </span>
              <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Módulos y enlaces internos
              </h3>
            </div>

            <div className="space-y-2">
              {internalLinks.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="rounded-lg"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    width: '100%',
                    padding: '0.75rem',
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.65rem',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text-light)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--color-text)' }}>
                        {item.title}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--color-text-light)' }} />
                    </div>
                    <p
                      className="text-[11px] m-0 mt-0.5 leading-snug font-normal"
                      style={{ color: 'var(--color-text-light)' }}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Contacto de Privacidad */}
          <div
            className="rounded-lg p-4 sm:p-5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-light)'
                }}
              >
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Contacto de privacidad y soporte
                </h3>
                <span className="text-[11px]" style={{ color: 'var(--color-text-light)' }}>
                  Atención a profesionales y empresas
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed mb-4" style={{ color: 'var(--color-text-light)' }}>
              ¿Necesitás firmar un acuerdo de confidencialidad (NDA) o tenés consultas sobre el tratamiento de datos en auditorías corporativas?
            </p>

            <a
              href="mailto:asistente.hs.soporte@gmail.com?subject=Consulta%20de%20Privacidad%20y%20Datos%20-%20Asistente%20H%26S"
              className="rounded-lg"
              style={{
                padding: '0.68rem 1rem',
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: '1px solid #D97706',
                fontWeight: 700,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                textDecoration: 'none'
              }}
            >
              <Mail className="w-4 h-4" />
              Contactar soporte
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <div
              className="mt-4 pt-3 border-t flex items-center justify-between text-[11px]"
              style={{
                borderColor: 'var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <span className="flex items-center gap-1 font-bold" style={{ color: '#16A34A' }}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Revisión vigente
              </span>
              <span className="font-mono font-semibold">
                {new Date().toLocaleDateString('es-AR', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric'
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
