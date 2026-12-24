import { createFileRoute } from '@tanstack/react-router';
import ReportCards from '../pages/ReportCards';

export const Route = createFileRoute('/report-cards')({ component: ReportCards });
