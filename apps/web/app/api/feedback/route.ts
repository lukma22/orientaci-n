import { NextResponse } from 'next/server';
import type { FeedbackResponse } from '../../../contracts';
import { handleApiError } from '../../../backend/http/respond';
import { readJsonBody } from '../../../backend/http/request';
import { submitFeedback } from '../../../backend/services/feedback.service';

export async function POST(request: Request) {
  try {
    const record = await submitFeedback(await readJsonBody(request));
    return NextResponse.json<FeedbackResponse>({ id: record.id, createdAt: record.createdAt }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'POST /api/feedback');
  }
}
