import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { ImpactView } from '@/components/impact/impact-view';
import { SkeletonBlock } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'Change Impact Analysis',
  description:
    'Blast-radius simulation across direct dependents, APIs, database touchpoints, and required tests.',
};

export default function ImpactPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <SkeletonBlock className="h-24 w-full" />
          <SkeletonBlock className="h-[520px] w-full" />
        </div>
      }
    >
      <ImpactView />
    </Suspense>
  );
}
