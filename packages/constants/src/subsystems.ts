/**
 * @vidyafloww/constants — Decoupled Subsystem Gateway & Port Configurations (ADR-012)
 *
 * Centralized registry for all decoupled subsystem micro-frontends and backends.
 * Dynamically resolves URLs across local development, containerized environments,
 * and production ingress subdomains.
 */

export interface SubsystemDefinition {
  id: string;
  name: string;
  subdomain: string;
  localPort: number;
  envKey: string;
}

export const SUBSYSTEMS = {
  DESIGN_LAB: {
    id: 'designlab',
    name: 'Design Lab & Visual Studio',
    subdomain: 'designlab.vidyafloww.com',
    localPort: 8010,
    envKey: 'VITE_SUBSYSTEM_DESIGNLAB_URL',
  },
  HOSTEL: {
    id: 'hostel',
    name: 'Hostel & Residential',
    subdomain: 'hostel.vidyafloww.com',
    localPort: 8011,
    envKey: 'VITE_SUBSYSTEM_HOSTEL_URL',
  },
  TRANSPORT: {
    id: 'transport',
    name: 'Transport & Telematics',
    subdomain: 'transport.vidyafloww.com',
    localPort: 8012,
    envKey: 'VITE_SUBSYSTEM_TRANSPORT_URL',
  },
  HR_MANAGE: {
    id: 'hr',
    name: 'HR & Biometrics',
    subdomain: 'hr.vidyafloww.com',
    localPort: 8013,
    envKey: 'VITE_SUBSYSTEM_HR_URL',
  },
  ELIBRARY: {
    id: 'elibrary',
    name: 'E-Library & NCERT Repository',
    subdomain: 'elibrary.vidyafloww.com',
    localPort: 8014,
    envKey: 'VITE_SUBSYSTEM_ELIBRARY_URL',
  },
  ECLASS: {
    id: 'eclass',
    name: 'E-Classroom Studio',
    subdomain: 'eclass.vidyafloww.com',
    localPort: 8016,
    envKey: 'VITE_SUBSYSTEM_ECLASS_URL',
  },
  PORTAL: {
    id: 'portal',
    name: 'Parent & Student Portal',
    subdomain: 'portal.vidyafloww.com',
    localPort: 8017,
    envKey: 'VITE_SUBSYSTEM_PORTAL_URL',
  },
  ADMISSIONS: {
    id: 'admissions',
    name: 'Admissions & Intake Hub',
    subdomain: 'admissions.vidyafloww.com',
    localPort: 8018,
    envKey: 'VITE_SUBSYSTEM_ADMISSIONS_URL',
  },
  LMS: {
    id: 'lms',
    name: 'LMS & Learning Cloud',
    subdomain: 'learn.vidyafloww.com',
    localPort: 8019,
    envKey: 'VITE_SUBSYSTEM_LMS_URL',
  },
  PAYMENTS: {
    id: 'payments',
    name: 'Payments & Fee Engine',
    subdomain: 'pay.vidyafloww.com',
    localPort: 8020,
    envKey: 'VITE_SUBSYSTEM_PAYMENTS_URL',
  },
  EXAMINATIONS: {
    id: 'examinations',
    name: 'Examination Assessment Engine',
    subdomain: 'exams.vidyafloww.com',
    localPort: 8021,
    envKey: 'VITE_SUBSYSTEM_EXAMINATIONS_URL',
  },
  COMMUNICATION: {
    id: 'communication',
    name: 'Communication & Broadcast Hub',
    subdomain: 'comms.vidyafloww.com',
    localPort: 8022,
    envKey: 'VITE_SUBSYSTEM_COMMUNICATION_URL',
  },
} as const;

export type SubsystemKey = keyof typeof SUBSYSTEMS;

const DEFAULT_SUBSYSTEM_DOMAIN = 'vidyafloww.com';

function resolveSubsystemHost(
  subsystem: (typeof SUBSYSTEMS)[SubsystemKey] | SubsystemDefinition,
  baseDomainOverride?: string
): string {
  const cleaned = baseDomainOverride?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!cleaned || cleaned === DEFAULT_SUBSYSTEM_DOMAIN) {
    return subsystem.subdomain;
  }
  if (subsystem.subdomain.endsWith(`.${DEFAULT_SUBSYSTEM_DOMAIN}`)) {
    const prefix = subsystem.subdomain.slice(0, -`.${DEFAULT_SUBSYSTEM_DOMAIN}`.length);
    return `${prefix}.${cleaned}`;
  }
  return `${subsystem.id}.${cleaned}`;
}

/**
 * Resolve target URL for a subsystem in local dev, staging, or production.
 * Supports environment variable overrides, VITE_SUBSYSTEM_BASE_DOMAIN, and automatic domain resolution.
 */
export function getSubsystemUrl(
  subsystem: (typeof SUBSYSTEMS)[SubsystemKey] | SubsystemDefinition,
  path: string = '',
  envOverride?: string,
  baseDomainOverride?: string
): string {
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
  const resolvedEnvOverride = envOverride ?? viteEnv?.[subsystem.envKey];
  if (resolvedEnvOverride && typeof resolvedEnvOverride === 'string' && resolvedEnvOverride.trim()) {
    return `${resolvedEnvOverride.trim().replace(/\/$/, '')}${path}`;
  }

  const resolvedBaseDomain = baseDomainOverride ?? viteEnv?.VITE_SUBSYSTEM_BASE_DOMAIN;
  const targetHost = resolveSubsystemHost(subsystem, resolvedBaseDomain);

  // If in browser, inspect hostname to determine whether to use localhost ports or configured HTTPS subdomains
  if (typeof window !== 'undefined') {
    const isLocalhost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '0.0.0.0';

    if (isLocalhost) {
      return `http://localhost:${subsystem.localPort}${path}`;
    }

    // In staging/production, route via the configured HTTPS subdomain
    return `https://${targetHost}${path}`;
  }

  if (resolvedBaseDomain && resolvedBaseDomain.trim()) {
    return `https://${targetHost}${path}`;
  }

  return `http://localhost:${subsystem.localPort}${path}`;
}
