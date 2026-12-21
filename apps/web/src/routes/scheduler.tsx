import { createFileRoute } from '@tanstack/react-router';
import Scheduler from '../pages/Scheduler';

export const Route = createFileRoute('/scheduler')({ component: Scheduler });
