import { createFileRoute } from '@tanstack/react-router';
import IdCards from '../pages/IdCards';

export const Route = createFileRoute('/id-cards')({ component: IdCards });
