import { createFileRoute } from '@tanstack/react-router';
import ModuleControl from '../pages/ModuleControl';

export const Route = createFileRoute('/modules')({ component: ModuleControl });
