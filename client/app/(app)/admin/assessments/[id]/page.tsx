'use client';
import { use } from 'react';
import { AssessmentEditor } from '@/components/assessments';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AssessmentEditor id={use(params).id} admin />;
}
