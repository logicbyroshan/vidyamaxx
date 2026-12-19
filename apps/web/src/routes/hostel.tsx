import { createFileRoute } from '@tanstack/react-router';
import Hostel from '../pages/Hostel';

export const Route = createFileRoute('/hostel')({ component: Hostel });
