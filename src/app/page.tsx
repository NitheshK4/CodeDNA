import type { Metadata } from 'next';
import { OverviewView } from '@/components/overview/overview-view';

export const metadata: Metadata = {
  title: 'Overview',
  description:
    'Executive repository architecture health, module coupling, and risk watchlist.',
};

export default function HomePage() {
  return <OverviewView />;
}
