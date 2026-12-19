import { createFileRoute } from '@tanstack/react-router';
import Admissions from '../pages/Admissions';

export const Route = createFileRoute('/admissions')({ component: Admissions });
