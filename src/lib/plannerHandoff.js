/**
 * Hand a search over to the trip planner form (components/PlanTrip.jsx)
 * across a route change. sessionStorage survives the navigation; a module
 * variable covers browsers where storage is blocked.
 */
const KEY = 'anth:planner-prefill';
let memory = null;

export function queuePlannerPrefill(detail) {
  memory = detail;
  try { sessionStorage.setItem(KEY, JSON.stringify(detail)); } catch { /* storage blocked */ }
  // If the planner is already mounted (same page), prefill it immediately.
  window.dispatchEvent(new CustomEvent('anth:plan-prefill', { detail }));
}

export function takePlannerPrefill() {
  let d = memory;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) d = JSON.parse(raw);
    sessionStorage.removeItem(KEY);
  } catch { /* storage blocked */ }
  memory = null;
  return d;
}
