import { adminRoute } from '../../../../../backend/http/admin-route';
import { getParticipant } from '../../../../../backend/services/admin.service';

/** GET /api/admin/participants/[id] → puntajes, respuestas y carreras de un participante. */
export const GET = adminRoute<{ params: Promise<{ id: string }> }>('GET /api/admin/participants/[id]', async (_request, { params }) => {
  return getParticipant((await params).id);
});
