import { adminRoute } from '../../../../../../backend/http/admin-route';
import { readJsonBody } from '../../../../../../backend/http/request';
import { resendParticipantMail } from '../../../../../../backend/services/admin.service';

/** POST /api/admin/participants/[id]/email → reenvía el perfil al correo de su cuenta. */
export const POST = adminRoute<{ params: Promise<{ id: string }> }>('POST /api/admin/participants/[id]/email', async (request, { params }) => {
  await readJsonBody(request); // comprueba origen y formato (CSRF)
  return resendParticipantMail((await params).id);
});
