import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { TimelineView } from '@/components/timeline/timeline-view';
import { SkeletonBlock } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'Temporal Timeline',
  description:
    'Chronological architecture evolution timeline, milestones, and commit comparison diff mode.',
};

export default function TimelinePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <SkeletonBlock className="h-44 w-full" />
          <SkeletonBlock className="h-[460px] w-full" />
        </div>
      }
    >
      <TimelineView />
    </Suspense>
  );
}
