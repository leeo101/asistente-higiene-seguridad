/**
 * Configuración centralizada de contacto de soporte.
 * Editá WHATSAPP_NUMBER si cambiás de línea (formato internacional sin +, ej: 5492645630948).
 */
export const SUPPORT_EMAIL = 'asistente.hs.soporte@gmail.com';
export const WHATSAPP_NUMBER = '5492645630948';
export const WHATSAPP_DEFAULT_TEXT = 'Hola, tengo una consulta sobre Asistente HYS.';

export function getWhatsAppUrl(customText: string = WHATSAPP_DEFAULT_TEXT): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(customText)}`;
}
