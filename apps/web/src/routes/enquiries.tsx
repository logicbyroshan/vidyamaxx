import { createFileRoute } from '@tanstack/react-router';
import Admissions from '../pages/Admissions';

function EnquiriesPage() {
  return <Admissions mode="enquiries" />;
}

export const Route = createFileRoute('/enquiries')({ component: EnquiriesPage });
