import React, { Suspense } from 'react';
import { ArchitectureExplorer } from '@/components/architecture/architecture-explorer';
import { SkeletonBlock } from '@/components/ui/primitives';

export default function ArchitecturePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-[600px] w-full" />
        </div>
      }
    >
      <ArchitectureExplorer />
    </Suspense>
  );
}
