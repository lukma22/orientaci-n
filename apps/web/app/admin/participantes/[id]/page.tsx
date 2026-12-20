import { ParticipantDetail } from '../../../../components/admin/Participants';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ParticipantDetail id={encodeURIComponent((await params).id)}/>;
}
