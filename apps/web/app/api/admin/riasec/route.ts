import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { getRiasecStats } from '../../../../backend/services/admin.service';

/** GET /api/admin/riasec → códigos más comunes, dimensiones y empates (?stage=&province=&canton=). */
export const GET = adminRoute('GET /api/admin/riasec', (request) => getRiasecStats(queryOf(request)));
