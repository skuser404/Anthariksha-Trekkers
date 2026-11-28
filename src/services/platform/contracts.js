/**
 * Cloud-Independent Platform Abstraction Contracts & Capabilities Registry.
 * Defines provider profiles (Supabase, AWS, GCP, Azure, Custom) without hardcoding
 * credentials or inventing unsupported capabilities.
 */

export const PLATFORM_PROVIDERS = [
  {
    id: 'supabase',
    name: 'Supabase',
    status: 'active',
    databaseEngine: 'PostgreSQL 17 (Managed)',
    authEngine: 'Supabase Auth (GoTrue / PKCE / TOTP)',
    storageEngine: 'Supabase Object Storage',
    emailEngine: 'External SMTP / Edge Function Relay',
    serverlessEngine: 'Supabase Edge Functions (Deno)',
    region: 'ap-southeast-2',
    supportsNativeRls: true,
    notes: 'Currently active provider for project nyeuhreixmpajemmhhwb (Free tier).'
  },
  {
    id: 'aws',
    name: 'Amazon Web Services (AWS)',
    status: 'ready_for_adapter',
    databaseEngine: 'Amazon RDS / Aurora PostgreSQL',
    authEngine: 'Amazon Cognito User Pools',
    storageEngine: 'Amazon S3 + CloudFront',
    emailEngine: 'Amazon SES',
    serverlessEngine: 'AWS Lambda + API Gateway',
    region: 'ap-south-1 (Mumbai recommended)',
    supportsNativeRls: false,
    unsupportedFeatures: [
      'Direct browser PostgREST queries & auth.uid() RLS (must route via API Gateway + Lambda context)',
      'Supabase Realtime Postgres CDC requires custom WebSocket / AppSync / SNS fanout'
    ],
    notes: 'Requires backend BFF gateway URL & IAM secret references configured server-side.'
  },
  {
    id: 'gcp',
    name: 'Google Cloud Platform (GCP)',
    status: 'ready_for_adapter',
    databaseEngine: 'Cloud SQL for PostgreSQL',
    authEngine: 'Google Cloud Identity Platform',
    storageEngine: 'Google Cloud Storage + Cloud CDN',
    emailEngine: 'External SMTP / Mailgun / SendGrid via Cloud Run',
    serverlessEngine: 'Cloud Run Services',
    region: 'asia-south1 (Mumbai recommended)',
    supportsNativeRls: false,
    unsupportedFeatures: [
      'Direct client PostgREST & Supabase Realtime channels (replace with Cloud Run API + SSE/PubSub)',
      'Native GoTrue MFA must map to Identity Platform TOTP enrollment'
    ],
    notes: 'OAuth identity maps naturally; requires Cloud Run API service account server-side.'
  },
  {
    id: 'azure',
    name: 'Microsoft Azure',
    status: 'ready_for_adapter',
    databaseEngine: 'Azure Database for PostgreSQL Flexible Server',
    authEngine: 'Microsoft Entra External ID',
    storageEngine: 'Azure Blob Storage + Front Door',
    emailEngine: 'Azure Communication Services / Microsoft Graph',
    serverlessEngine: 'Azure Functions',
    region: 'centralindia / southindia',
    supportsNativeRls: false,
    unsupportedFeatures: [
      'Direct PostgREST / auth.uid() policies require Azure Functions session middleware',
      'Realtime database broadcasts require Azure SignalR Service'
    ],
    notes: 'Enterprise Entra RBAC supported via custom claims mapped to admin_role_assignments.'
  },
  {
    id: 'custom',
    name: 'Self-Hosted / Custom Infrastructure',
    status: 'ready_for_adapter',
    databaseEngine: 'PostgreSQL 16+ (Docker / Kubernetes / VM)',
    authEngine: 'OIDC / Keycloak / Custom JWT Service',
    storageEngine: 'MinIO / S3-compatible Object Storage',
    emailEngine: 'Custom SMTP Relay (TLS)',
    serverlessEngine: 'Node.js / Go REST Gateway',
    region: 'Operator-managed',
    supportsNativeRls: false,
    unsupportedFeatures: [
      'Requires operator-managed TLS termination, backup cron, and Postgres HA'
    ],
    notes: 'Compatible via REST Gateway adapter implementing the standard repository/auth/storage endpoints.'
  }
];

export const ADMIN_ROLES = [
  { key: 'super_admin', label: 'Super Administrator', tier: 'Root', description: 'Full platform governance across operations, content, security, and approvals.' },
  { key: 'root_infra_admin', label: 'Root / Infrastructure Admin', tier: 'Root', description: 'Cloud provider readiness, migration planning, backups, restores, and SMTP secrets.' },
  { key: 'security_admin', label: 'Security Administrator', tier: 'Privileged', description: 'RBAC role management, MFA enforcement, session revocation, security incidents.' },
  { key: 'content_admin', label: 'Content Administrator', tier: 'Standard', description: 'Treks, destinations, itineraries, pages, themes, FAQs, media library, and drafts.' },
  { key: 'booking_admin', label: 'Booking Administrator', tier: 'Standard', description: 'Reservations, trip planning enquiries, batch schedules, and guest coordination.' },
  { key: 'finance_admin', label: 'Finance Administrator', tier: 'Privileged', description: 'Pricing rules, seasonal overrides, coupons, revenue reports, and refund audit.' },
  { key: 'support_admin', label: 'Support Administrator', tier: 'Standard', description: 'Customer profiles, contact messages, privacy requests, and unsubscribe reviews.' },
  { key: 'read_only_auditor', label: 'Read-Only Auditor', tier: 'Audit', description: 'Inspect logs, revisions, approvals, compliance tables, and security telemetry without mutations.' }
];

export function normalizeProviderError(err, providerId = 'supabase') {
  const message = err?.message || String(err || 'Unknown backend error');
  const code = err?.code || err?.status || null;
  const missingRelation =
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    /does not exist|could not find the table|could not find the function/i.test(message);

  return {
    provider: providerId,
    code,
    message,
    missingRelation,
    retryable: /network|fetch|timeout|503|504/i.test(message)
  };
}
