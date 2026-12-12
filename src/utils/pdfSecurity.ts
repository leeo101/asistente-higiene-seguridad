import QRCode from 'qrcode';
import { apiFetch } from '../services/apiClient';

export interface SignatureGpsCoords {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface SignatureLegalEvidence {
  serverTimestamp: string;
  timestampSource: 'server' | 'client';
  ipAddress?: string;
  gpsCoords?: SignatureGpsCoords | null;
  userAgent?: string;
}

export interface DocumentSecuritySeal {
  documentId: string;
  hash: string;
  shortHash: string;
  timestamp: string;
  timestampSource?: 'server' | 'client';
  ipAddress?: string;
  gpsCoords?: SignatureGpsCoords | null;
  qrDataUrl: string;
  verificationUrl: string;
}

/**
 * Captura evidencia legal no bloqueante para una firma:
 * - Timestamp autoritativo del servidor + IP real del firmante (/api/signature-attestation)
 * - Coordenadas GPS opcionales (con timeout corto para nunca frenar el flujo de firma)
 */
export async function captureSignatureEvidence(options: {
  includeGps?: boolean;
  timeoutMs?: number;
} = {}): Promise<SignatureLegalEvidence> {
  const { includeGps = false, timeoutMs = 3500 } = options;

  let serverTimestamp = new Date().toISOString();
  let timestampSource: 'server' | 'client' = 'client';
  let ipAddress: string | undefined;
  let userAgent: string | undefined = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : undefined;

  const serverPromise = (async () => {
    try {
      const res = await apiFetch('/api/signature-attestation', {
        method: 'GET',
        auth: false,
        timeoutMs,
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.serverTimestamp) {
          serverTimestamp = String(data.serverTimestamp);
          timestampSource = 'server';
        }
        if (data?.ipAddress && data.ipAddress !== 'unknown') {
          ipAddress = String(data.ipAddress);
        }
        if (data?.userAgent) {
          userAgent = String(data.userAgent);
        }
      }
    } catch {
      // Fallback silencioso a timestamp local si el usuario está offline
    }
  })();

  const gpsPromise = includeGps
    ? new Promise<SignatureGpsCoords | null>((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          resolve(null);
          return;
        }
        const timer = setTimeout(() => resolve(null), timeoutMs);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            clearTimeout(timer);
            resolve({
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracy: Math.round(pos.coords.accuracy),
            });
          },
          () => {
            clearTimeout(timer);
            resolve(null);
          },
          { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 }
        );
      })
    : Promise.resolve<SignatureGpsCoords | null>(null);

  const [, gpsCoords] = await Promise.all([serverPromise, gpsPromise]);

  return {
    serverTimestamp,
    timestampSource,
    ipAddress,
    gpsCoords,
    userAgent,
  };
}

/**
  Genera un hash SHA-256 usando la Web Crypto API nativa del navegador.
 */
export async function generateDocumentHash(payload: string | object): Promise<string> {
  const contentString = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const encoder = new TextEncoder();
  const data = encoder.encode(contentString);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
  Genera el sello completo de seguridad de integridad con Hash SHA-256 y QR Code de verificación.
 */
export async function generatePDFSecuritySeal(
  documentId: string,
  payloadData: object,
  baseUrl: string = window.location.origin,
  evidence?: Partial<SignatureLegalEvidence>
): Promise<DocumentSecuritySeal> {
  const timestamp = evidence?.serverTimestamp || new Date().toISOString();
  const timestampSource = evidence?.timestampSource || 'client';
  const ipAddress = evidence?.ipAddress;
  const gpsCoords = evidence?.gpsCoords ?? null;
  const rawPayload = {
    documentId,
    timestamp,
    ...(ipAddress ? { ipAddress } : {}),
    ...(gpsCoords ? { gpsCoords } : {}),
    data: payloadData,
  };
  const hash = await generateDocumentHash(rawPayload);
  const shortHash = hash.substring(0, 16).toUpperCase();
  const verificationUrl = `${baseUrl}/verify?doc=${encodeURIComponent(documentId)}&hash=${hash}`;

  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(verificationUrl, {
      margin: 1,
      width: 120,
      color: {
        dark: '#1e293b',
        light: '#ffffff'
      }
    });
  } catch (err) {
    console.error('[PDF SECURITY] Error generando código QR:', err);
  }

  return {
    documentId,
    hash,
    shortHash,
    timestamp,
    timestampSource,
    ipAddress,
    gpsCoords,
    qrDataUrl,
    verificationUrl
  };
}

/**
  Dibuja el sello de seguridad en el pie de página de un documento jsPDF
 */
export function drawPDFSecurityFooter(
  doc: any, // instancia de jsPDF
  seal: DocumentSecuritySeal,
  pageNumber: number,
  totalPages: number
) {
  const pageSize = doc.internal.pageSize;
  const pageWidth = pageSize.width || pageSize.getWidth();
  const pageHeight = pageSize.height || pageSize.getHeight();

  const footerY = pageHeight - 14;

  doc.saveGraphicsState && doc.saveGraphicsState();
  
  // Línea divisoria
  doc.setDrawColor(226, 232, 240); // #e2e8f0
  doc.setLineWidth(0.5);
  doc.line(14, footerY - 4, pageWidth - 14, footerY - 4);

  // Texto del Sello Digital
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139); // #64748b

  const textLeft = `DOCUMENTO OFICIAL VERIFICADO | HASH SHA-256: ${seal.shortHash}...`;
  const traceabilityParts = [
    `ID: ${seal.documentId}`,
    `Emisión${seal.timestampSource === 'server' ? ' (UTC Servidor)' : ''}: ${new Date(seal.timestamp).toLocaleDateString('es-AR')} ${new Date(seal.timestamp).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`,
  ];
  if (seal.ipAddress) traceabilityParts.push(`IP: ${seal.ipAddress}`);
  if (seal.gpsCoords) traceabilityParts.push(`GPS: ${seal.gpsCoords.lat}, ${seal.gpsCoords.lng}`);
  const textSub = traceabilityParts.join(' | ');
  
  doc.text(textLeft, 14, footerY);
  doc.text(textSub, 14, footerY + 4);

  // Código QR (si existe data URL)
  if (seal.qrDataUrl) {
    try {
      doc.addImage(seal.qrDataUrl, 'PNG', pageWidth - 26, footerY - 4, 12, 12);
    } catch (e) {}
  }

  // Número de página
  const pageStr = `Página ${pageNumber} de ${totalPages}`;
  doc.text(pageStr, pageWidth - 30, footerY + 4, { align: 'right' });

  doc.restoreGraphicsState && doc.restoreGraphicsState();
}
