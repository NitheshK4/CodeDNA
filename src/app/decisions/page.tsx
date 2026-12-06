import React, { Suspense } from 'react';
import { DecisionsView } from '@/components/decisions/decisions-view';
import { SkeletonBlock } from '@/components/ui/primitives';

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
