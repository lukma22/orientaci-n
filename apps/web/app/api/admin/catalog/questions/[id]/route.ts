import { adminRoute } from '../../../../../../backend/http/admin-route';
import { readJsonBody } from '../../../../../../backend/http/request';
import { updateQuestion } from '../../../../../../backend/services/admin.service';

/** PATCH /api/admin/catalog/questions/[id] → cambia el texto o la dimensión (queda en el historial). */
export const PATCH = adminRoute<{ params: Promise<{ id: string }> }>('PATCH /api/admin/catalog/questions/[id]', async (request, { params }) => {
  const body = await readJsonBody(request);
  return updateQuestion((await params).id, body);
});
