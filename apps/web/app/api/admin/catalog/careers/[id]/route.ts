import { adminRoute } from '../../../../../../backend/http/admin-route';
import { readJsonBody } from '../../../../../../backend/http/request';
import { updateCareerProfile } from '../../../../../../backend/services/admin.service';

/** PATCH /api/admin/catalog/careers/[id] → guarda o borra el perfil RIASEC de una carrera. */
export const PATCH = adminRoute<{ params: Promise<{ id: string }> }>('PATCH /api/admin/catalog/careers/[id]', async (request, { params }) => {
  const body = await readJsonBody(request);
  return updateCareerProfile((await params).id, body);
});
