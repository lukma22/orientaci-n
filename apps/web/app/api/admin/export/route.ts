import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { exportParticipants } from '../../../../backend/services/admin.service';

/** GET /api/admin/export?mode=operativo|analitico&format=csv|xlsx&…filtros → descarga del archivo. */
export const GET = adminRoute('GET /api/admin/export', async (request) => {
  const { file, filename, contentType } = await exportParticipants(queryOf(request));
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
