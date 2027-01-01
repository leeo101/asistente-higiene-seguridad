import { GEMINI_FLASH_MODELS } from './_geminiModels.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { verifyProToken, setCorsHeaders } from './_verifyToken.js';

export default async function handler(req, res) {
    // CORS — restricted to known origins
    const corsOk = setCorsHeaders(req, res);
    if (!corsOk) return;

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // 🔐 Firebase Auth verification
    const user = await verifyProToken(req, res);
    if (!user) return;

    try {
        const { reportType, reportData } = req.body;
        if (!reportType || !reportData) return res.status(400).json({ error: 'Faltan datos del reporte' });

        // 🛡️ Seguridad anti-gasto: limitar tamaño de datos enviados
        const dataStr = typeof reportData === 'string' ? reportData : JSON.stringify(reportData);
        if (dataStr.length > 10000) {
            return res.status(400).json({ error: 'Los datos del reporte exceden el límite permitido (10KB).' });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) return res.status(500).json({ error: 'Falta la API Key de Gemini' });

        const genAI = new GoogleGenerativeAI(apiKey);
        const models = GEMINI_FLASH_MODELS;

        const isErgonomics =
            String(reportType || '').toLowerCase().includes('ergonom') ||
            String(reportType || '').includes('886');

        const ergonomicsRules = isErgonomics
            ? `\nREGLAS ESTRICTAS PARA ERGONOMÍA (ARGENTINA — RES. SRT N° 886/15 Y RES. MTESS N° 295/03):
- El límite de peso de referencia vigente en Argentina es 25 kg (Res. MTESS 295/03 / ISO 11228-1). NUNCA menciones 30 kg.
- PROHIBIDO inventar posturas, alturas o condiciones que contradigan los datos numéricos recibidos (por ejemplo, si alturaV >= 50 cm, NUNCA digas "desde el nivel del suelo").
- Mantené coherencia absoluta entre el nivelRiesgoGlobal, el resultado de IL / nivelRiesgoNIOSH en Planilla 2.A y tu conclusión (ej. si NIOSH dio Nivel 1 Aceptable e IL <= 1.0, NO digas "riesgo elevado de levantamiento").
- Si hay factores adicionales marcados en Planilla 1 (como bipedestación, empuje, transporte, posturas, etc.), indicá que requieren seguimiento en Planilla 3 y sus evaluaciones específicas complementarias.
- Usá tono técnico-profesional formal en español argentino, sin mencionar jamás "IA" ni "inteligencia artificial".`
            : '';

        const prompt = `Actúa como un experto consultor en Higiene y Seguridad Laboral en Argentina.
Analiza los siguientes datos extraídos de un reporte de "${reportType}":
${JSON.stringify(reportData)}
${ergonomicsRules}

Redacta una concisa y profesional conclusión técnica (entre 2 y 3 párrafos cortos).
La conclusión debe analizar los resultados técnicos reales, indicar si hay desvíos según normativa y proponer recomendaciones concretas.
Importante: tu respuesta debe contener ÚNICAMENTE el texto de la conclusión final, listo para insertar en un documento como respuesta cruda (sin comillas adicionales, sin bloque json, sin emojis, ni texto de saludo previo).`;

        let result;
        for (const modelName of models) {
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                result = await model.generateContent(prompt);
                if (result) break;
            } catch (err) { continue; }
        }

        if (!result) throw new Error('Todos los modelos de IA fallaron');

        return res.status(200).json({ conclusion: result.response.text().trim() });
    } catch (error) {
        console.error("Error in AI Conclusion:", error);
        return res.status(500).json({ error: 'Error generando la conclusión', details: error.message });
    }
}
