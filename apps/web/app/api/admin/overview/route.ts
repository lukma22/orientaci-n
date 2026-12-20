import { adminRoute } from '../../../../backend/http/admin-route';
import { getOverview } from '../../../../backend/services/admin.service';

/** GET /api/admin/overview → totales, duración, correos y registros por día y semana. */
export const GET = adminRoute('GET /api/admin/overview', () => getOverview());
