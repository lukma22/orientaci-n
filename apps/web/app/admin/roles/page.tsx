import { Suspense } from 'react';
import { Accounts } from '../../../components/admin/Accounts';

export default function Page() {
  return <Suspense><Accounts/></Suspense>;
}
