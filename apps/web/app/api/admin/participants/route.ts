import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { listParticipants } from '../../../../backend/services/admin.service';

/** GET /api/admin/participants → participantes filtrados, de 25 en 25 (?q=&stage=&…&page=). */
export const GET = adminRoute('GET /api/admin/participants', (request) => listParticipants(queryOf(request)));
