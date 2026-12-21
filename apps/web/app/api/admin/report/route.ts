import { adminRoute, queryOf } from '../../../../backend/http/admin-route';
import { exportStatsReport } from '../../../../backend/services/admin-report';

/** GET /api/admin/report?format=pdf|xlsx&stage=&province=&canton= → reporte de estadísticas descargable. */
export const GET = adminRoute('GET /api/admin/report', async (request) => {
  const { file, filename, contentType } = await exportStatsReport(queryOf(request));
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
