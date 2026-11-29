import { Dashboard } from '@/components/dashboard';
import { UnitDetail } from '@/components/units';
export async function generateMetadata({params}:{params:Promise<{slug:string[]}>}) { return {title:(await params).slug.join('/')}; }
export default async function Page({params}:{params:Promise<{slug:string[]}>}) {
  const name=(await params).slug.join('/');
  return <Dashboard selection={{ view: 'unit', name }}><UnitDetail /></Dashboard>;
}
