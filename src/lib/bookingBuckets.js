/**
 * Pure customer record categorization helpers shared between UI and Node verification.
 * - Completed treks come ONLY from admin-verified `status === 'completed'` (never auto-inferred by date).
 * - Enquiries remain strictly separated from confirmed tickets.
 */
export function bucketCustomerRecords(bookings = [], enquiries = []) {
  const upcoming = [];
  const pending = [];
  const completed = [];
  const cancelled = [];

  for (const row of bookings || []) {
    if (row.status === 'completed') {
      completed.push(row);
    } else if (row.status === 'cancelled') {
      cancelled.push(row);
    } else if (row.status === 'confirmed') {
      upcoming.push(row);
    } else {
      pending.push(row);
    }
  }

  return {
    enquiries: Array.isArray(enquiries) ? enquiries : [],
    upcoming,
    pending,
    completed,
    cancelled,
  };
}
