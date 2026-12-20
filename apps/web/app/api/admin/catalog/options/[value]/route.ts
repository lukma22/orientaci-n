import { adminRoute } from '../../../../../../backend/http/admin-route';
import { readJsonBody } from '../../../../../../backend/http/request';
import { updateOption } from '../../../../../../backend/services/admin.service';

/** PATCH /api/admin/catalog/options/[value] → cambia la etiqueta de una opción de respuesta. */
export const PATCH = adminRoute<{ params: Promise<{ value: string }> }>('PATCH /api/admin/catalog/options/[value]', async (request, { params }) => {
  const body = await readJsonBody(request);
  return updateOption((await params).value, body);
});
