import { Suspense } from 'react';
import { Participants } from '../../../components/admin/Participants';

// Suspense: la tabla lee sus filtros de la URL (useSearchParams).
export default function Page() {
  return <Suspense><Participants/></Suspense>;
}
