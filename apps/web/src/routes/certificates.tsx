import { createFileRoute } from '@tanstack/react-router';
import Certificates from '../pages/Certificates';

export const Route = createFileRoute('/certificates')({ component: Certificates });
