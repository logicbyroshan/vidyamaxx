import { createFileRoute } from '@tanstack/react-router';
import Payroll from '../pages/Payroll';

export const Route = createFileRoute('/payroll')({ component: Payroll });
