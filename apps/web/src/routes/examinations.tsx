import { createFileRoute } from '@tanstack/react-router';
import Examinations from '../pages/Examinations';

export const Route = createFileRoute('/examinations')({ component: Examinations });
