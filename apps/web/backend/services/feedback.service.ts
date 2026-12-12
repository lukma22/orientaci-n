import { FeedbackRequest } from '../../contracts';
import { getFeedbackRepository, type FeedbackRecord } from '../../db';
import { parseInput } from '../validators/parse';

export async function submitFeedback(body: unknown): Promise<FeedbackRecord> {
  const { message, assessmentId } = parseInput(FeedbackRequest, body);
  return getFeedbackRepository().create(message, assessmentId);
}
