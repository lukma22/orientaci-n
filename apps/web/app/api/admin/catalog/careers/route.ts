import { adminRoute } from '../../../../../backend/http/admin-route';
import { getCatalogCareers } from '../../../../../backend/services/admin.service';

/** GET /api/admin/catalog/careers → carreras activas con su perfil RIASEC. */
export const GET = adminRoute('GET /api/admin/catalog/careers', () => getCatalogCareers());
