import { adminRoute } from '../../../../../backend/http/admin-route';
import { getCatalogQuestions } from '../../../../../backend/services/admin.service';

/** GET /api/admin/catalog/questions → preguntas, opciones e historial de cambios. */
export const GET = adminRoute('GET /api/admin/catalog/questions', () => getCatalogQuestions());
