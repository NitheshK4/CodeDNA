import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { DecisionsView } from '@/components/decisions/decisions-view';
import { SkeletonBlock } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'Architecture Decisions',
  description:
    'Searchable Architecture Decision Records (ADRs) and inferred undocumented conventions.',
};

export default function DecisionsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <SkeletonBlock className="h-14 w-full" />
          <SkeletonBlock className="h-[520px] w-full" />
        </div>
      }
    >
      <DecisionsView />
    </Suspense>
  );
}
