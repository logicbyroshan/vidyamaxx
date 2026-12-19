import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import Admissions from '../pages/Admissions';
import Certificates from '../pages/Certificates';
import Communication from '../pages/Communication';
import Examinations from '../pages/Examinations';
import Finance from '../pages/Finance';
import Hostel from '../pages/Hostel';
import Integrations from '../pages/Integrations';
import Library from '../pages/Library';
import Transport from '../pages/Transport';
import Payroll from '../pages/Payroll';
import Leave from '../pages/Leave';
import Tasks from '../pages/Tasks';
import Alumni from '../pages/Alumni';

vi.mock('../stores/globalStore', async (load) => {
  const original = await load<typeof import('../stores/globalStore')>();
  const state = {
    ...original.useGlobalStore.getInitialState(),
    activeMembership: { id: 'membership', school_id: 'school', user_type: 'SCHOOL_ADMIN' },
  };
  return { ...original, useGlobalStore: (select = (s: typeof state) => s) => select(state) };
});

const pages = { Admissions, Certificates, Communication, Examinations, Finance,
  Hostel, Integrations, Library, Transport, Payroll, Leave, Tasks, Alumni };

it.each(Object.entries(pages))('renders %s before records arrive', (_, Page) => {
  const client = new QueryClient();
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={client}><Page /></QueryClientProvider>,
  );
  expect(markup).toContain('<');
  expect(markup).not.toContain('NaN');
  client.clear();
});
