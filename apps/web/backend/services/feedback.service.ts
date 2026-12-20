import { FeedbackRequest } from '../../contracts';
import { getAssessmentRepository, getFeedbackRepository, type FeedbackRecord } from '../../db';
import { parseInput } from '../validators/parse';
import { requireCurrentUser } from './auth.service';

export async function submitFeedback(body: unknown): Promise<FeedbackRecord> {
  const user = await requireCurrentUser();
  const { message } = parseInput(FeedbackRequest, body);
  const assessment = await getAssessmentRepository().findByUserId(user.id);
  return getFeedbackRepository().create(message, assessment?.id);
}
