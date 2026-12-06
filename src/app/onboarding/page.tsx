import type { Metadata } from 'next';
import React from 'react';
import { OnboardingView } from '@/components/onboarding/onboarding-view';

export const metadata: Metadata = {
  title: 'Developer Onboarding',
  description:
    '5-step guided architectural onboarding path and module directory for new engineers.',
};

export default function OnboardingPage() {
  return <OnboardingView />;
}
