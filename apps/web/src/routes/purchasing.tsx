import { createFileRoute } from '@tanstack/react-router';
import Purchasing from '../pages/Purchasing';

export const Route = createFileRoute('/purchasing')({ component: Purchasing });
