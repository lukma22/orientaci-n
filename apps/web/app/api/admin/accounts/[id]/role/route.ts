import { adminRoute } from '../../../../../../backend/http/admin-route';
import { readJsonBody } from '../../../../../../backend/http/request';
import { changeRole } from '../../../../../../backend/services/admin.service';

/** PATCH /api/admin/accounts/[id]/role → da o quita el rol de administrador. */
export const PATCH = adminRoute<{ params: Promise<{ id: string }> }>('PATCH /api/admin/accounts/[id]/role', async (request, { params }, admin) => {
  const body = await readJsonBody(request);
  return changeRole((await params).id, body, admin);
});
