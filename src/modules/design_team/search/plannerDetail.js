import { getPlaceSync } from '../../../lib/geography.js';
import { getCategory, BUDGET_OPTIONS, ACTIVITY_TYPES, DIFFICULTY_OPTIONS } from './categoryConfig.js';
import { CASCADE } from './searchQuery.js';

/**
 * Convert a search into the trip-planner form's shape
 * (components/PlanTrip.jsx → planning_requests table).
 */
export function buildPlannerDetail(category, v, experiences = []) {
  const names = CASCADE[category].map((k) => getPlaceSync(v[k])?.name).filter(Boolean);
  const trek = v.trek ? experiences.find((x) => x.slug === v.trek)?.title : null;
  const extras = [
    trek && `Trek: ${trek}`,
    v.difficulty && `Difficulty: ${DIFFICULTY_OPTIONS.find((d) => d.value === v.difficulty)?.label}`,
    v.budget && `Budget: ${BUDGET_OPTIONS.find((b) => b.value === v.budget)?.label} per person`,
    v.experience && `Experience: ${v.experience}`,
    v.rooms && `Rooms: ${v.rooms}`,
    'Sent from website search'
  ].filter(Boolean);

  return {
    category: getCategory(category).title,
    destination: names.length ? [...names].reverse().join(', ') : null,
    start_date: v.date || v.checkin || v.from || null,
    end_date: v.checkout || v.to || null,
    people: v.travellers || v.participants || v.visitors || v.guests || null,
    stay_type: category === 'homestays' ? 'Homestay' : null,
    activities: v.activity ? ACTIVITY_TYPES.find((a) => a.value === v.activity)?.label : null,
    special_request: extras.join(' · ')
  };
}
