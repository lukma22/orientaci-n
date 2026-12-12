import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '../../../backend/config/env';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'brujula-web',
    database: isSupabaseConfigured() ? 'supabase' : 'not-configured',
    timestamp: new Date().toISOString(),
  });
}
