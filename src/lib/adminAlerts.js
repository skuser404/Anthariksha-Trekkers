/**
 * Operational Alerts & Staff Notification Helpers (Phase 14).
 *
 * Reuses existing Step 68 `staff_notifications` RPC records and safely merges
 * live derived operational alerts (pending reviews, recent group photos,
 * system health degradations, security incidents, open refunds/cancellations).
 *
 * Guarantees:
 *   - Deterministic deduplication (prevents alert spam).
 *   - Strict PII/secret redaction via `redactText` (no emails, phones, JWTs).
 *   - Zero unsolicited marketing notifications.
 *   - Zero fabricated alert items when underlying data is empty.
 */
import { redactText } from './logger.js';
import { HEALTH_STATUSES } from './systemHealth.js';

export const ALERT_CATEGORIES = Object.freeze({
  booking_new: { label: 'New Booking', section: 'ticketing', defaultSeverity: 'info' },
  enquiry_new: { label: 'New Enquiry', section: 'bookings', defaultSeverity: 'action' },
  review_new: { label: 'New Review', section: 'reviews', defaultSeverity: 'info' },
  review_pending: { label: 'Review Awaiting Approval', section: 'reviews', defaultSeverity: 'action' },
  group_photo_new: { label: 'Group Photo Upload', section: 'group_pictures', defaultSeverity: 'info' },
  payment_failure: { label: 'Payment Failure', section: 'collections', defaultSeverity: 'critical' },
  system_failure: { label: 'System Failure', section: 'cloud', defaultSeverity: 'critical' },
  integration_failure: { label: 'Integration Issue', section: 'cloud', defaultSeverity: 'warning' },
  cancellation_requested: { label: 'Cancellation Request', section: 'ticketing', defaultSeverity: 'warning' },
  refund_open: { label: 'Open Refund', section: 'collections', defaultSeverity: 'warning' },
  security_incident: { label: 'Security Incident', section: 'security', defaultSeverity: 'critical' },
});

const SEVERITY_RANK = { info: 1, action: 2, warning: 3, critical: 4 };

export function getAlertRouteSection(kind) {
  const k = String(kind || '').toLowerCase();
  if (ALERT_CATEGORIES[k]) return ALERT_CATEGORIES[k].section;
  if (/payment|refund|collection/.test(k)) return 'collections';
  if (/review/.test(k)) return 'reviews';
  if (/group_photo|picture/.test(k)) return 'group_pictures';
  if (/security|incident|auth/.test(k)) return 'security';
  if (/system|health|integration|edge|backup|db/.test(k)) return 'cloud';
  if (/booking|enquiry|cancel/.test(k)) return 'ticketing';
  return 'overview';
}

export function severityBadgeClass(severity) {
  switch (severity) {
    case 'critical':
      return 'border-red-400/40 bg-red-500/15 text-red-200';
    case 'warning':
      return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
    case 'action':
      return 'border-sky-400/40 bg-sky-500/15 text-sky-200';
    default:
      return 'border-cream/20 bg-cream/[0.06] text-cream/75';
  }
}

export function dedupeOperationalAlerts(alerts = [], maxItems = 15) {
  const byKey = new Map();
  for (const raw of Array.isArray(alerts) ? alerts : []) {
    if (!raw || typeof raw !== 'object') continue;
    const dedupKey = String(
      raw.dedupKey ||
      `${raw.kind || 'alert'}:${raw.entityType || 'none'}:${raw.entityId || 'global'}`
    ).slice(0, 160);
    const normalized = {
      id: String(raw.id || dedupKey),
      dedupKey,
      source: raw.source === 'db' ? 'db' : 'derived',
      kind: String(raw.kind || 'system_failure'),
      severity: SEVERITY_RANK[raw.severity] ? raw.severity : 'info',
      title: redactText(raw.title || 'Operational alert', 140),
      body: redactText(raw.body || '', 260),
      entityType: raw.entityType || null,
      entityId: raw.entityId || null,
      read: Boolean(raw.read),
      createdAt: raw.createdAt || null,
      section: getAlertRouteSection(raw.kind),
    };
    const prev = byKey.get(dedupKey);
    if (!prev) {
      byKey.set(dedupKey, normalized);
    } else {
      const prevRank = SEVERITY_RANK[prev.severity] || 0;
      const nextRank = SEVERITY_RANK[normalized.severity] || 0;
      const prevTime = prev.createdAt ? Date.parse(prev.createdAt) : 0;
      const nextTime = normalized.createdAt ? Date.parse(normalized.createdAt) : 0;
      // Keep higher severity, or newer timestamp on tie; prefer DB-persisted row when equal.
      if (
        nextRank > prevRank ||
        (nextRank === prevRank && nextTime > prevTime) ||
        (nextRank === prevRank && nextTime === prevTime && normalized.source === 'db' && prev.source !== 'db')
      ) {
        byKey.set(dedupKey, normalized);
      }
    }
  }
  return [...byKey.values()]
    .sort((a, b) => {
      const sr = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
      if (sr !== 0) return sr;
      return (b.createdAt ? Date.parse(b.createdAt) : 0) - (a.createdAt ? Date.parse(a.createdAt) : 0);
    })
    .slice(0, Math.max(1, maxItems));
}

export function normalizeStaffNotifications(rows = []) {
  if (!Array.isArray(rows)) return [];
  return rows.map((n) => ({
    id: n.id,
    dedupKey: n.dedup_key || `db:${n.kind || 'notice'}:${n.entity_type || 'none'}:${n.entity_id || n.id}`,
    source: 'db',
    kind: n.kind || 'system_failure',
    severity: SEVERITY_RANK[n.severity] ? n.severity : 'info',
    title: n.title || 'Staff notification',
    body: n.body || '',
    entityType: n.entity_type || null,
    entityId: n.entity_id || null,
    read: Boolean(n.read),
    createdAt: n.created_at || null,
  }));
}

export function deriveOperationalAlerts({
  staffNotifications = [],
  summary = null,
  pendingReviewsCount = null,
  recentGroupPhotos = [],
  healthChecks = [],
  openIncidentsCount = null,
} = {}) {
  const list = [...normalizeStaffNotifications(staffNotifications)];

  if (summary && typeof summary === 'object') {
    const newEnq = Number(summary.enquiries?.pending || 0);
    if (newEnq > 0) {
      list.push({
        dedupKey: 'derived:enquiry_pending',
        source: 'derived',
        kind: 'enquiry_new',
        severity: 'action',
        title: `${newEnq} booking enquir${newEnq === 1 ? 'y' : 'ies'} awaiting review`,
        body: 'Review enquiry details and respond promptly through Ticketing or Bookings.',
        entityType: 'booking_enquiries',
        entityId: 'pending',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    const cancelReq = Number(summary.cancellations?.requested || 0);
    if (cancelReq > 0) {
      list.push({
        dedupKey: 'derived:cancellations_requested',
        source: 'derived',
        kind: 'cancellation_requested',
        severity: 'warning',
        title: `${cancelReq} cancellation request(s) pending`,
        body: 'Verify cancellation policy eligibility before confirming changes.',
        entityType: 'cancellations',
        entityId: 'requested',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    const openRefunds = Number(summary.refunds?.open_count || 0);
    if (openRefunds > 0) {
      list.push({
        dedupKey: 'derived:refunds_open',
        source: 'derived',
        kind: 'refund_open',
        severity: 'warning',
        title: `${openRefunds} open refund(s) in queue`,
        body: 'Reconcile payment ledger and complete authorized refund approvals.',
        entityType: 'refunds',
        entityId: 'open',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (typeof pendingReviewsCount === 'number' && pendingReviewsCount > 0) {
    list.push({
      dedupKey: 'derived:reviews_pending',
      source: 'derived',
      kind: 'review_pending',
      severity: 'action',
      title: `${pendingReviewsCount} customer review(s) awaiting approval`,
      body: 'Moderate submitted ratings, photos, and publication consent.',
      entityType: 'testimonials',
      entityId: 'pending',
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  const pendingPhotos = Array.isArray(recentGroupPhotos)
    ? recentGroupPhotos.filter((p) => p && (p.moderation_status === 'pending' || p.publication_status !== 'published')).length
    : 0;
  if (pendingPhotos > 0) {
    list.push({
      dedupKey: 'derived:group_photos_pending',
      source: 'derived',
      kind: 'group_photo_new',
      severity: 'info',
      title: `${pendingPhotos} recent group photo(s) pending batch/consent publish`,
      body: 'Link a real batch number and verify participant consent before publishing.',
      entityType: 'trek_group_pictures',
      entityId: 'pending',
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  if (typeof openIncidentsCount === 'number' && openIncidentsCount > 0) {
    list.push({
      dedupKey: 'derived:security_incidents_open',
      source: 'derived',
      kind: 'security_incident',
      severity: 'critical',
      title: `${openIncidentsCount} open security incident(s)`,
      body: 'Inspect SOC workflow to contain, investigate, and close active incidents.',
      entityType: 'security_incidents',
      entityId: 'open',
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  for (const hc of Array.isArray(healthChecks) ? healthChecks : []) {
    if (!hc) continue;
    if (hc.status === HEALTH_STATUSES.UNAVAILABLE) {
      list.push({
        dedupKey: `derived:health:${hc.id}`,
        source: 'derived',
        kind: hc.id === 'payment_gateway' || hc.id === 'auth_service' ? 'integration_failure' : 'system_failure',
        severity: hc.critical !== false ? 'critical' : 'warning',
        title: `${hc.label} is unavailable`,
        body: hc.detail || 'Live health probe failed.',
        entityType: 'health_check',
        entityId: hc.id,
        read: false,
        createdAt: hc.checkedAt || new Date().toISOString(),
      });
    } else if (hc.status === HEALTH_STATUSES.DEGRADED) {
      list.push({
        dedupKey: `derived:health:${hc.id}`,
        source: 'derived',
        kind: 'integration_failure',
        severity: 'warning',
        title: `${hc.label} is degraded`,
        body: hc.detail || 'Live health probe reported degraded response.',
        entityType: 'health_check',
        entityId: hc.id,
        read: false,
        createdAt: hc.checkedAt || new Date().toISOString(),
      });
    }
  }

  return dedupeOperationalAlerts(list);
}
