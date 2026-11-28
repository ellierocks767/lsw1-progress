import { Dashboard } from '@/components/dashboard';
import { UnitTable } from '@/components/units';
export const metadata = { title: 'Units' };
export default function Page() { return <Dashboard selection={{ view: 'units' }}><UnitTable /></Dashboard>; }
