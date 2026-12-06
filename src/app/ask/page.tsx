import React, { Suspense } from 'react';
import { AskView } from '@/components/ask/ask-view';
import { SkeletonBlock } from '@/components/ui/primitives';

export default function AskPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-[520px] w-full" />
        </div>
      }
    >
      <AskView />
    </Suspense>
  );
}
