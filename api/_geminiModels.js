/**
 * Cadena centralizada de modelos Gemini para los endpoints serverless.
 * Se prioriza gemini-2.5-flash, con respaldo a 2.5-flash-lite y al alias latest.
 */
export const GEMINI_FLASH_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest'
];
