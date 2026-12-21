import aiAdvisor from './_ai-advisor.js';
import aiAtsGenerator from './_ai-ats-generator.js';
import aiChat from './_ai-chat.js';
import aiLegalSummary from './_ai-legal-summary.js';
import aiReportConclusion from './_ai-report-conclusion.js';
import aiStopcard from './_ai-stopcard.js';
import analyzeContractorDoc from './_analyze-contractor-doc.js';
import analyzeExtinguisher from './_analyze-extinguisher.js';
import analyzeGeneralRisks from './_analyze-general-risks.js';
import analyzeImage from './_analyze-image.js';
import analyzeTrainingSheet from './_analyze-training-sheet.js';
import dailyInsight from './_daily-insight.js';
import emergencyChat from './_emergency-chat.js';
import predictAccidents from './_predict-accidents.js';
import visionAts from './_vision-ats.js';

const AI_ROUTES = {
  '/api/ai-advisor': aiAdvisor,
  '/api/ai-ats-generator': aiAtsGenerator,
  '/api/ai-chat': aiChat,
  '/api/ai-legal-summary': aiLegalSummary,
  '/api/ai-report-conclusion': aiReportConclusion,
  '/api/ai-stopcard': aiStopcard,
  '/api/analyze-contractor-doc': analyzeContractorDoc,
  '/api/analyze-extinguisher': analyzeExtinguisher,
  '/api/analyze-general-risks': analyzeGeneralRisks,
  '/api/analyze-training-sheet': analyzeTrainingSheet,
  '/api/analyze-image': analyzeImage,
  '/api/daily-insight': dailyInsight,
  '/api/emergency-chat': emergencyChat,
  '/api/predict-accidents': predictAccidents,
  '/api/vision-ats': visionAts
};

export default async function handler(req, res) {
  const pathname = (req.url || '').split('?')[0].replace(/\/+$/, '');
  const routeHandler = AI_ROUTES[pathname];
  if (routeHandler) return routeHandler(req, res);
  return res.status(404).json({ error: 'Ruta de IA no encontrada.' });
}
