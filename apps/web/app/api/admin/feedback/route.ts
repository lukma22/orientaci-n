import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { listFeedback } from '../../../../backend/services/admin.service';

/** GET /api/admin/feedback → opiniones recibidas, de la más reciente a la más antigua (?page=). */
export const GET = adminRoute('GET /api/admin/feedback', (request) => listFeedback(queryOf(request)));
