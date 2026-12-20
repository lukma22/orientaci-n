import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { listAccounts } from '../../../../backend/services/admin.service';

/** GET /api/admin/accounts → cuentas (participantes y administradores) y últimos cambios de rol. */
export const GET = adminRoute('GET /api/admin/accounts', async (request, _context, admin) => listAccounts(queryOf(request), admin));
