import { createFileRoute } from '@tanstack/react-router';
import Communication from '../pages/Communication';

export const Route = createFileRoute('/communication')({ component: Communication });
