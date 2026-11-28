import { Dashboard } from '@/components/dashboard';
import { Overview } from '@/components/overview';
export default function Page() { return <Dashboard selection={{ view: 'overview' }}><Overview /></Dashboard>; }
