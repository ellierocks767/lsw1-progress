import { Dashboard } from '@/components/dashboard';
import { Candidates } from '@/components/candidates';
export const metadata = { title: 'Candidates' };
export default function Page() { return <Dashboard selection={{ view: 'candidates' }}><Candidates /></Dashboard>; }
