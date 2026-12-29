import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/messages')({
  beforeLoad: () => {
    throw redirect({
      to: '/communication',
      search: { view: 'messages' } as never,
      replace: true,
    });
  },
});
