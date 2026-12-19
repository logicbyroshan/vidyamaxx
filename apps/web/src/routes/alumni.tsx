import { createFileRoute } from '@tanstack/react-router';
import Alumni from '../pages/Alumni';

export const Route = createFileRoute('/alumni')({ component: Alumni });
