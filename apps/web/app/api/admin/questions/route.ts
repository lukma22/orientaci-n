import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { getQuestionStats } from '../../../../backend/services/admin.service';

/** GET /api/admin/questions → distribución de respuestas por pregunta (?stage=&province=&canton=). */
export const GET = adminRoute('GET /api/admin/questions', (request) => getQuestionStats(queryOf(request)));
