import React, { useState } from 'react';
import { X, Plus, Trash2, Shuffle, FileText, AlertTriangle, CheckCircle2, Gauge, Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  exportRandomDrawActPdf,
  type AlcoholDrugWorkerRecord,
  type SgcHeaderInfo
} from '../utils/alcoholDrugPdf';

export interface AlcoholDevice {
  id: string;
  code: string; // Ej: ALC-01
  model: string;
  serial: string;
  calibrationDate: string;
  calibrationExpiry: string;
  labName?: string;
}

export function isCalibrationExpired(expiryDate?: string): boolean {
  if (!expiryDate) return false;
  const d = new Date(expiryDate + 'T23:59:59');
  return !isNaN(d.getTime()) && d.getTime() < Date.now();
}

/* ── 1. MAESTRO DE ALCOHOLÍMETROS / EQUIPOS ───────────────────────────────── */
export function DeviceManagerModal({
  open,
  onClose,
  devices,
  onSaveDevices
}: {
  open: boolean;
  onClose: () => void;
  devices: AlcoholDevice[];
  onSaveDevices: (next: AlcoholDevice[]) => void;
}) {
  const [form, setForm] = useState<Omit<AlcoholDevice, 'id'>>({
    code: `ALC-0${devices.length + 1}`,
    model: 'Dräger Alcotest 6820',
    serial: '',
    calibrationDate: new Date().toISOString().slice(0, 10),
    calibrationExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    labName: 'INTI / Laboratorio Habilitado'
  });

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.calibrationExpiry) {
      toast.error('Completá el Código del equipo y el Vencimiento de calibración');
      return;
    }
    const next: AlcoholDevice = {
      id: `dev-${Date.now()}`,
      ...form,
      code: form.code.trim().toUpperCase(),
      model: form.model.trim(),
      serial: form.serial.trim(),
      labName: form.labName?.trim()
    };
    onSaveDevices([next, ...devices]);
    setForm({
      code: `ALC-0${devices.length + 2}`,
      model: '',
      serial: '',
      calibrationDate: new Date().toISOString().slice(0, 10),
      calibrationExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      labName: 'INTI / Laboratorio Habilitado'
    });
    toast.success('Alcoholímetro agregado al maestro de equipos');
  };

  return (
    <div className="fixed inset-0 z-[1150] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between">
          <h3 className="m-0 text-base sm:text-lg font-black flex items-center gap-2">
            <Gauge size={20} className="text-blue-500" /> Maestro de Alcoholímetros y Calibraciones
          </h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] font-bold block mb-1">Código *</label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="ALC-01"
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">Marca / Modelo</label>
              <input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Dräger Alcotest..."
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">N° Serie</label>
              <input
                value={form.serial}
                onChange={(e) => setForm({ ...form, serial: e.target.value })}
                placeholder="SN-88421"
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] font-bold block mb-1">Última Calibración</label>
              <input
                type="date"
                value={form.calibrationDate}
                onChange={(e) => setForm({ ...form, calibrationDate: e.target.value })}
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">Venc. Calibración *</label>
              <input
                type="date"
                required
                value={form.calibrationExpiry}
                onChange={(e) => setForm({ ...form, calibrationExpiry: e.target.value })}
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1">Laboratorio</label>
              <input
                value={form.labName || ''}
                onChange={(e) => setForm({ ...form, labName: e.target.value })}
                placeholder="INTI / SAC"
                className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus size={14} /> Agregar Equipo
          </button>
        </form>

        <div className="space-y-2">
          {devices.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">No hay alcoholímetros cargados aún.</p>
          ) : (
            devices.map((d) => {
              const expired = isCalibrationExpired(d.calibrationExpiry);
              return (
                <div
                  key={d.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    expired
                      ? 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-500/40'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="text-xs space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="font-black">{d.code}</strong>
                      <span className="text-slate-600 dark:text-slate-300">{d.model || 'Alcoholímetro'}</span>
                      {expired ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white inline-flex items-center gap-1">
                          <AlertTriangle size={11} /> CALIBRACIÓN VENCIDA
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 size={11} /> VIGENTE
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {d.serial ? `Serie: ${d.serial} · ` : ''}Vence: <strong>{d.calibrationExpiry}</strong>
                      {d.labName ? ` · ${d.labName}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSaveDevices(devices.filter((x) => x.id !== d.id))}
                    aria-label="Eliminar equipo"
                    className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/30 cursor-pointer shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* ── 2. SORTEADOR ALEATORIO CERTIFICADO ───────────────────────────────────── */
export function RandomDrawModal({
  open,
  onClose,
  workers,
  selectedYear,
  currentQ,
  companyName,
  sgcHeader,
  onRegisterForWorker
}: {
  open: boolean;
  onClose: () => void;
  workers: AlcoholDrugWorkerRecord[];
  selectedYear: number;
  currentQ: 1 | 2 | 3;
  companyName: string;
  sgcHeader: SgcHeaderInfo;
  onRegisterForWorker: (workerId: string) => void;
}) {
  const [drawCount, setDrawCount] = useState<number>(3);
  const [prioritizeMissingQ, setPrioritizeMissingQ] = useState<boolean>(true);
  const [drawn, setDrawn] = useState<{
    list: AlcoholDrugWorkerRecord[];
    seed: string;
    timestamp: string;
    totalEligible: number;
  } | null>(null);

  if (!open) return null;

  const runDraw = () => {
    const missingInQ = workers.filter((w) => {
      return !w.tests.some((t) => {
        if (!t.date.startsWith(`${selectedYear}-`)) return false;
        const m = parseInt(t.date.split('-')[1], 10) - 1;
        const q = m <= 3 ? 1 : m <= 7 ? 2 : 3;
        return q === currentQ;
      });
    });

    const pool = prioritizeMissingQ && missingInQ.length > 0 ? [...missingInQ] : [...workers];
    if (pool.length === 0) {
      toast.error('No hay trabajadores disponibles para sortear');
      return;
    }

    // Fisher-Yates shuffle con crypto.getRandomValues si está disponible
    for (let i = pool.length - 1; i > 0; i--) {
      const rand =
        typeof crypto !== 'undefined' && crypto.getRandomValues
          ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
          : Math.random();
      const j = Math.floor(rand * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const count = Math.max(1, Math.min(drawCount, pool.length));
    const seed = `PSA-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const timestamp = new Date().toLocaleString('es-AR');

    setDrawn({
      list: pool.slice(0, count),
      seed,
      timestamp,
      totalEligible: pool.length
    });
    toast.success(`Sorteo realizado: ${count} trabajador(es) seleccionados`);
  };

  return (
    <div className="fixed inset-0 z-[1150] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between">
          <h3 className="m-0 text-base sm:text-lg font-black flex items-center gap-2">
            <Shuffle size={20} className="text-indigo-500" /> Sorteo Aleatorio Certificado
          </h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
          Seleccioná personal al azar con semilla de auditoría y generá el <strong>Acta de Sorteo PDF</strong> para respaldo ante sindicato y RRHH.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="text-xs font-bold block mb-1">Cantidad a sortear</label>
            <input
              type="number"
              min={1}
              max={Math.max(1, workers.length)}
              value={drawCount}
              onChange={(e) => setDrawCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <input
              type="checkbox"
              checked={prioritizeMissingQ}
              onChange={(e) => setPrioritizeMissingQ(e.target.checked)}
              className="w-4 h-4 accent-indigo-600"
            />
            Priorizar sin control en {currentQ}° Cuatr.
          </label>
        </div>

        <button
          type="button"
          onClick={runDraw}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center justify-center gap-2"
        >
          <Shuffle size={15} /> Ejecutar Sorteo Aleatorio
        </button>

        {drawn && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Semilla: <strong className="font-mono text-slate-800 dark:text-slate-200">{drawn.seed}</strong></span>
              <span>Elegibles: <strong>{drawn.totalEligible}</strong></span>
            </div>

            <div className="space-y-2">
              {drawn.list.map((w, idx) => (
                <div key={w.id} className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-between gap-2">
                  <div className="text-xs min-w-0">
                    <div className="font-black truncate">{idx + 1}. {w.fullName}</div>
                    <div className="text-[11px] text-slate-500">DNI {w.dni}{w.sector ? ` · ${w.sector}` : ''}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRegisterForWorker(w.id);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-extrabold text-[11px] border-none cursor-pointer shrink-0"
                  >
                    + Control
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                exportRandomDrawActPdf({
                  selectedWorkers: drawn.list,
                  totalEligible: drawn.totalEligible,
                  seed: drawn.seed,
                  timestamp: drawn.timestamp,
                  prioritizeMissingQ,
                  cuatrimestre: currentQ,
                  companyName,
                  sgcHeader
                })
              }
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white font-extrabold text-xs border-none cursor-pointer flex items-center justify-center gap-1.5"
            >
              <FileText size={15} /> Descargar Acta de Sorteo (PDF)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 3. EDITOR DE ENCABEZADO SGC ──────────────────────────────────────────── */
export function SgcHeaderModal({
  open,
  onClose,
  sgcHeader,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  sgcHeader: SgcHeaderInfo;
  onSave: (next: SgcHeaderInfo) => void;
}) {
  const [local, setLocal] = useState<SgcHeaderInfo>(sgcHeader);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1150] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(local);
          toast.success('Encabezado SGC actualizado');
          onClose();
        }}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center justify-between">
          <h3 className="m-0 text-base font-black flex items-center gap-2">
            <Settings size={18} className="text-slate-500" /> Encabezado Documental SGC
          </h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold block mb-1">Código Documento</label>
            <input
              value={local.code}
              onChange={(e) => setLocal({ ...local, code: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Revisión</label>
            <input
              value={local.revision}
              onChange={(e) => setLocal({ ...local, revision: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-bold block mb-1">Fecha de Vigencia</label>
          <input
            type="date"
            value={local.date}
            onChange={(e) => setLocal({ ...local, date: e.target.value })}
            className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer">
            Cancelar
          </button>
          <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-extrabold border-none cursor-pointer">
            Guardar SGC
          </button>
        </div>
      </form>
    </div>
  );
}
