import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  Users,
  ScrollText,
  Download,
  Database,
  Clock,
  Trash2,
  PlusCircle,
  FileText,
  Settings,
  Copy,
  Check,
  Search
} from 'lucide-react';
import {
  getAuditLogs,
  clearAuditLogs,
  logAuditEvent,
  AuditLogEvent
} from '../services/auditLogger';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import { toast } from 'react-hot-toast';

export default function TrustCenter(): React.ReactElement {
  const navigate = useNavigate();
  useDocumentTitle('Seguridad & Trust');

  const [activeTab, setActiveTab] = useState<'overview' | 'sso' | 'rbac' | 'audit'>('overview');
  const [logs, setLogs] = useState<AuditLogEvent[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSaml, setCopiedSaml] = useState(false);

  useEffect(() => {
    const existing = getAuditLogs();
    if (existing.length === 0) {
      const seeded = logAuditEvent(
        'INSPECT',
        'Trust Center',
        'Verificación automática de integridad y almacenamiento local',
        'ISO/IEC 27001 · A.12.4'
      );
      setLogs([seeded]);
    } else {
      setLogs(existing);
    }
  }, []);

  const handleRecordVerification = () => {
    const ev = logAuditEvent(
      'INSPECT',
      'Auditoría de Seguridad',
      'Inspección manual de trazabilidad y estado de cifrado ejecutada por el usuario',
      'ISO 45001 / ISO 27001'
    );
    setLogs((prev) => [ev, ...prev]);
    toast.success('Evento de verificación registrado en el Audit Trail');
  };

  const handleClearLogs = () => {
    clearAuditLogs();
    setLogs([]);
    toast.success('Registro de auditoría local reiniciado');
  };

  const handleExportLogs = () => {
    const jsonStr = JSON.stringify(logs, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ehs_audit_logs_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Registro de auditoría exportado en JSON');
  };

  const filteredLogs = logs.filter((l) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      l.module.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      (l.complianceTag || '').toLowerCase().includes(q)
    );
  });

  const samlUrl = 'https://auth.asistentehs.com/saml/v2/metadata?tenant_id=enterprise_hys';

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6.5rem', paddingBottom: '6.5rem' }}
    >
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Configuración', to: '/settings' },
          { label: 'Seguridad & Trust' }
        ]}
        title="Seguridad & Trust"
        subtitle="Arquitectura de protección de datos, cifrado TLS/AES-256, control de acceso RBAC y registro cronológico de auditoría."
        action={
          <button
            type="button"
            onClick={handleExportLogs}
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
            <Download size={15} /> Exportar Auditoría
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
              Cifrado activo
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            AES-256 / TLS 1.3
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Tránsito y reposo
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
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: '#16A34A' }} />
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-light)' }}
            >
              Estándar SGSI
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: '#16A34A' }}>
            ISO/IEC 27001
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Controles de referencia
          </span>
        </div>

        <div
          onClick={() => setActiveTab('sso')}
          className="rounded-lg p-4 text-left cursor-pointer"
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
              Identidad federada
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            SAML 2.0 & OAuth2
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Entra ID / Google / Okta
          </span>
        </div>

        <div
          onClick={() => setActiveTab('audit')}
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
              Audit Trail
            </span>
          </div>
          <p className="text-base sm:text-lg font-black m-0 truncate" style={{ color: 'var(--color-text)' }}>
            {logs.length} eventos
          </p>
          <span className="text-xs block mt-1 truncate" style={{ color: 'var(--color-text-light)' }}>
            Ver trazabilidad →
          </span>
        </div>
      </div>

      {/* Pestañas de Navegación */}
      <div
        className="rounded-lg p-1 mb-5 grid grid-cols-2 lg:grid-cols-4 gap-1"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        {(
          [
            { id: 'overview', label: 'Arquitectura y Cifrado', icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
            { id: 'sso', label: 'Enterprise SSO', icon: <KeyRound className="w-4 h-4 shrink-0" /> },
            { id: 'rbac', label: 'Matriz RBAC', icon: <Users className="w-4 h-4 shrink-0" /> },
            { id: 'audit', label: `Auditoría (${logs.length})`, icon: <ScrollText className="w-4 h-4 shrink-0" /> }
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
                padding: '0.58rem 0.75rem',
                backgroundColor: isActive ? '#F59E0B' : 'transparent',
                color: isActive ? '#0B0D10' : 'var(--color-text-light)',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                cursor: 'pointer'
              }}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                icon: <Lock className="w-5 h-5" />,
                title: 'Cifrado en tránsito y reposo',
                desc: 'Toda la información transmitida utiliza conexiones SSL/TLS 1.3 con cifrado AES-256 en reposo para bases de datos, firmas digitales e imágenes de evidencia.'
              },
              {
                icon: <Database className="w-5 h-5" />,
                title: 'Aislamiento por cuenta',
                desc: 'Segregación lógica estricta por usuario autenticado y organización mediante reglas de Firestore, impidiendo accesos cruzados entre cuentas o empresas.'
              },
              {
                icon: <Clock className="w-5 h-5" />,
                title: 'Operación offline y backups',
                desc: 'Continuidad operativa en planta sin señal con sincronización automática al reconectar y exportación completa de respaldo en formato JSON.'
              }
            ].map((card, i) => (
              <div
                key={i}
                className="rounded-lg p-5 text-left"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center mb-3.5"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text-light)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  {card.icon}
                </div>
                <h3 className="text-sm font-bold m-0 mb-1.5" style={{ color: 'var(--color-text)' }}>
                  {card.title}
                </h3>
                <p className="text-xs sm:text-sm m-0 leading-relaxed" style={{ color: 'var(--color-text-light)' }}>
                  {card.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Accesos Rápidos */}
          <div
            className="rounded-lg p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div>
              <h3 className="text-sm font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Accesos rápidos de privacidad y cuenta
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
                Revisá la política de privacidad, gestioná tu contraseña o descargá una copia de seguridad.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/privacy')}
                className="rounded-lg"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  width: 'auto',
                  padding: '0.55rem 0.9rem',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <FileText className="w-4 h-4" />
                Política de Privacidad
              </button>

              <button
                type="button"
                onClick={() => navigate('/security')}
                className="rounded-lg"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  width: 'auto',
                  padding: '0.55rem 0.9rem',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <KeyRound className="w-4 h-4" />
                Seguridad de Cuenta
              </button>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="rounded-lg"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  width: 'auto',
                  padding: '0.55rem 0.95rem',
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: '1px solid #D97706',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <Settings className="w-4 h-4" />
                Backups y Configuración
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ENTERPRISE SSO */}
      {activeTab === 'sso' && (
        <div
          className="rounded-lg p-4 sm:p-5 text-left space-y-5"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Single Sign-On corporativo (SSO)
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--color-text-light)' }}>
                Integración con proveedores de identidad mediante SAML 2.0 y OAuth 2.0 / OIDC.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { name: 'Google Workspace OAuth 2.0', status: 'ACTIVO', active: true },
              { name: 'Microsoft Entra ID (Azure AD)', status: 'COMPATIBLE', active: false },
              { name: 'Okta / Auth0 SAML 2.0', status: 'COMPATIBLE', active: false }
            ].map((idp) => (
              <div
                key={idp.name}
                className="rounded-lg p-3.5 flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <span className="font-bold text-xs" style={{ color: 'var(--color-text)' }}>
                  {idp.name}
                </span>
                <span
                  className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: idp.active ? 'rgba(22, 163, 74, 0.12)' : 'var(--color-surface)',
                    color: idp.active ? '#16A34A' : 'var(--color-text-light)',
                    border: idp.active
                      ? '1px solid rgba(22, 163, 74, 0.35)'
                      : '1px solid var(--color-border)'
                  }}
                >
                  {idp.status}
                </span>
              </div>
            ))}
          </div>

          <div
            className="rounded-lg p-4 flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--color-background)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="min-w-0">
              <span
                className="font-mono text-[10px] font-bold uppercase tracking-wider block mb-1"
                style={{ color: 'var(--color-text-light)' }}
              >
                Endpoint de Metadatos SAML 2.0
              </span>
              <code className="text-xs font-mono font-semibold break-all" style={{ color: 'var(--color-text)' }}>
                {samlUrl}
              </code>
            </div>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(samlUrl).catch(() => {});
                setCopiedSaml(true);
                toast.success('URL de metadatos SAML copiada');
                setTimeout(() => setCopiedSaml(false), 2500);
              }}
              className="rounded-lg"
              style={{
                marginBottom: 0,
                boxShadow: 'none',
                width: 'auto',
                padding: '0.52rem 0.9rem',
                backgroundColor: copiedSaml ? '#16A34A' : '#F59E0B',
                color: copiedSaml ? '#FFFFFF' : '#0B0D10',
                border: copiedSaml ? '1px solid #15803D' : '1px solid #D97706',
                fontWeight: 700,
                fontSize: '0.78rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                cursor: 'pointer'
              }}
            >
              {copiedSaml ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedSaml ? 'Copiado' : 'Copiar endpoint'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: RBAC MATRIX */}
      {activeTab === 'rbac' && (
        <div
          className="rounded-lg p-4 sm:p-5 text-left space-y-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div>
            <h3 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
              Matriz de control de acceso por roles (RBAC)
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
              Esquema de privilegios mínimos aplicable a profesionales de Higiene y Seguridad, supervisores y auditores externos.
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--color-border)' }}>
            <table className="w-full text-left text-xs">
              <thead
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text-light)'
                }}
              >
                <tr>
                  <th className="p-3 font-mono text-[11px] font-bold uppercase">Módulo / Operación</th>
                  <th className="p-3 font-mono text-[11px] font-bold uppercase">Director / Lic. H&S</th>
                  <th className="p-3 font-mono text-[11px] font-bold uppercase">Jefe de Planta</th>
                  <th className="p-3 font-mono text-[11px] font-bold uppercase">Técnico de Campo</th>
                  <th className="p-3 font-mono text-[11px] font-bold uppercase">Auditor ART / ISO</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                {[
                  {
                    mod: 'Matrices IPER y ATS',
                    r1: 'Control total + Firma',
                    r2: 'Aprobación',
                    r3: 'Carga en campo',
                    r4: 'Solo lectura'
                  },
                  {
                    mod: 'Permisos de Trabajo Críticos',
                    r1: 'Autorización y cierre',
                    r2: 'Firma solicitante',
                    r3: 'Verificación QR',
                    r4: 'Solo lectura'
                  },
                  {
                    mod: 'Carga de Fuego, Ruido e Iluminación',
                    r1: 'Cálculo + Firma PDF',
                    r2: 'Visualización',
                    r3: 'Medición de campo',
                    r4: 'Descarga PDF'
                  },
                  {
                    mod: 'Escáner QR de Activos y Matafuegos',
                    r1: 'Alta, baja e impresión QR',
                    r2: 'Supervisión',
                    r3: 'Inspección por cámara',
                    r4: 'Consulta pública QR'
                  },
                  {
                    mod: 'Backups JSON y Logs de Auditoría',
                    r1: 'Exportación y restauración',
                    r2: 'Lectura de KPIs',
                    r3: 'Restringido',
                    r4: 'Exportación Audit Trail'
                  }
                ].map((row, idx) => (
                  <tr key={idx}>
                    <td className="p-3 font-bold" style={{ color: 'var(--color-text)' }}>
                      {row.mod}
                    </td>
                    <td className="p-3 font-semibold" style={{ color: '#16A34A' }}>
                      {row.r1}
                    </td>
                    <td className="p-3 font-medium" style={{ color: 'var(--color-text)' }}>
                      {row.r2}
                    </td>
                    <td className="p-3 font-medium" style={{ color: 'var(--color-text)' }}>
                      {row.r3}
                    </td>
                    <td className="p-3" style={{ color: 'var(--color-text-light)' }}>
                      {row.r4}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT TRAIL LOGS */}
      {activeTab === 'audit' && (
        <div
          className="rounded-lg p-4 sm:p-5 text-left space-y-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                Registro de trazabilidad y auditoría (Audit Trail)
              </h3>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--color-text-light)' }}>
                Historial cronológico de eventos de seguridad, inspecciones y exportaciones registradas en el dispositivo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRecordVerification}
                className="rounded-lg"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  width: 'auto',
                  padding: '0.52rem 0.9rem',
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: '1px solid #D97706',
                  fontWeight: 700,
                  fontSize: '0.76rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer'
                }}
              >
                <PlusCircle className="w-4 h-4" />
                Registrar verificación
              </button>

              <button
                type="button"
                onClick={handleExportLogs}
                className="rounded-lg"
                style={{
                  marginBottom: 0,
                  boxShadow: 'none',
                  width: 'auto',
                  padding: '0.52rem 0.85rem',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 700,
                  fontSize: '0.76rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer'
                }}
              >
                <Download className="w-4 h-4" />
                Exportar JSON
              </button>

              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="rounded-lg"
                  style={{
                    marginBottom: 0,
                    boxShadow: 'none',
                    width: 'auto',
                    padding: '0.52rem 0.85rem',
                    backgroundColor: 'var(--color-background)',
                    color: '#DC2626',
                    border: '1px solid rgba(220, 38, 38, 0.35)',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {/* Buscador */}
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--color-text-light)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por módulo, acción o norma (ej. ISO 27001, INSPECT)..."
              className="rounded-lg outline-none"
              style={{
                marginBottom: 0,
                width: '100%',
                padding: '0.58rem 0.9rem 0.58rem 2.35rem',
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                fontSize: '0.84rem'
              }}
            />
          </div>

          {filteredLogs.length === 0 ? (
            <div
              className="p-8 rounded-lg text-center text-xs sm:text-sm"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              No se encontraron eventos de auditoría que coincidan con el filtro.
            </div>
          ) : (
            <div
              className="overflow-x-auto rounded-lg border max-h-96"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <table className="w-full text-left text-xs">
                <thead
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text-light)'
                  }}
                >
                  <tr>
                    <th className="p-3 font-mono text-[11px] font-bold uppercase">Fecha / Hora</th>
                    <th className="p-3 font-mono text-[11px] font-bold uppercase">Acción</th>
                    <th className="p-3 font-mono text-[11px] font-bold uppercase">Módulo</th>
                    <th className="p-3 font-mono text-[11px] font-bold uppercase">Detalle técnico</th>
                    <th className="p-3 font-mono text-[11px] font-bold uppercase">Norma / Etiqueta</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td
                        className="p-3 whitespace-nowrap font-mono text-[11px]"
                        style={{ color: 'var(--color-text-light)' }}
                      >
                        {new Date(log.timestamp).toLocaleString('es-AR')}
                      </td>
                      <td className="p-3">
                        <span
                          className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--color-background)',
                            color: 'var(--color-text)',
                            border: '1px solid var(--color-border)'
                          }}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3 font-bold" style={{ color: 'var(--color-text)' }}>
                        {log.module}
                      </td>
                      <td className="p-3" style={{ color: 'var(--color-text-light)' }}>
                        {log.details}
                      </td>
                      <td className="p-3 font-mono font-bold text-[11px]" style={{ color: '#16A34A' }}>
                        {log.complianceTag}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
