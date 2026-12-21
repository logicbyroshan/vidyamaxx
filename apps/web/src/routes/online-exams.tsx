import { createFileRoute } from '@tanstack/react-router';
import OnlineExams from '../pages/OnlineExams';

export const Route = createFileRoute('/online-exams')({ component: OnlineExams });
