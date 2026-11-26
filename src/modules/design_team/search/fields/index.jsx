/**
 * Category-specific field sets. Each receives the same props from
 * AdventureSearchPanel:
 *   values, errors, experiences,
 *   set(key, value)          — plain field
 *   setLoc(key, placeId)     — cascade level (clears deeper levels)
 *   pick(placeId)            — fill every cascade level from one place
 */
import { useMemo } from 'react';
import DestinationSelector from '../DestinationSelector.jsx';
import DateSelector from '../DateSelector.jsx';
import TravellerSelector from '../TravellerSelector.jsx';
import { SelectField, CascadeSelect } from '../controls.jsx';
import { DIFFICULTY_OPTIONS, BUDGET_OPTIONS, ACTIVITY_TYPES, EXPERIENCE_CATEGORY_OPTIONS } from '../categoryConfig.js';
import { isWithin } from '../../../../lib/geography.js';
import { deepestLocation } from '../searchQuery.js';

const Primary = ({ children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">{children}</div>
);
const Refine = ({ title = 'Refine', children, cols = 'lg:grid-cols-5' }) => (
  <fieldset className="mt-3">
    <legend className="sr-only">{title}</legend>
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${cols} gap-3`}>{children}</div>
  </fieldset>
);

const single = (key, label, hint) => [{ key, label, hint, min: 1, max: 30 }];
const peopleSummary = (key, noun) => (v) => `${v[key]} ${v[key] === 1 ? noun : `${noun}s`}`;

// ── TREKKING ───────────────────────────────────────────────────────────────
export function TrekkingSearchFields({ values: v, errors: e, set, setLoc, pick, experiences }) {
  const scopeLoc = deepestLocation('trekking', v);
  const trekOptions = useMemo(
    () =>
      experiences
        .filter((x) => x.categories.includes('trekking') && x.placeId && (!scopeLoc || isWithin(x.placeId, scopeLoc)))
        .map((x) => ({ value: x.slug, label: x.title })),
    [experiences, scopeLoc]
  );
  return (
    <>
      <Primary>
        <DestinationSelector
          wide
          value={v.destination || v.district || v.region || ''}
          onSelect={(id) => (id ? pick(id) : setLoc('country', v.country))}
          within={v.country || undefined}
          experience="trekking"
          placeholder="Kudremukh, Mullayanagiri, Karnataka…"
          error={e.destination}
        />
        <DateSelector label="Date" value={v.date} onChange={(x) => set('date', x)} error={e.date} />
        <TravellerSelector
          label="Travellers"
          rows={single('travellers', 'Travellers', 'Age limits vary by trek')}
          values={v}
          onChange={set}
          summary={peopleSummary('travellers', 'Traveller')}
          error={e.travellers}
        />
      </Primary>
      <Refine title="Refine by place, trek and difficulty">
        <CascadeSelect level="country" value={v.country} onChange={(id) => setLoc('country', id)} />
        <CascadeSelect level="region" label="State" parentId={v.country} value={v.region} onChange={(id) => setLoc('region', id)} />
        <CascadeSelect level="district" parentId={v.region} value={v.district} onChange={(id) => setLoc('district', id)} />
        <SelectField
          label="Specific trek"
          value={v.trek}
          onChange={(slug) => {
            const exp = experiences.find((x) => x.slug === slug);
            if (exp?.placeId) pick(exp.placeId, { trek: slug });
            else set('trek', slug);
          }}
          options={trekOptions}
          placeholder={trekOptions.length === 1 ? 'Any (1 trek here)' : trekOptions.length ? `Any of ${trekOptions.length} treks` : 'No treks listed here yet'}
          disabled={!trekOptions.length}
        />
        <SelectField label="Trek difficulty" value={v.difficulty} onChange={(x) => set('difficulty', x)} options={DIFFICULTY_OPTIONS} placeholder="Any difficulty" />
      </Refine>
    </>
  );
}

// ── ACTIVITIES ─────────────────────────────────────────────────────────────
export function ActivitySearchFields({ values: v, errors: e, set, pick }) {
  return (
    <>
      <Primary>
        <SelectField
          label="Activity type"
          value={v.activity}
          onChange={(x) => set('activity', x)}
          options={ACTIVITY_TYPES.map((a) => ({ value: a.value, label: a.label }))}
          placeholder="Any activity"
          error={e.activity}
        />
        <DestinationSelector
          value={v.destination}
          onSelect={(id) => pick(id)}
          placeholder="Gokarna, Charmadi, Manali…"
          error={e.destination}
        />
        <DateSelector value={v.date} onChange={(x) => set('date', x)} error={e.date} />
        <TravellerSelector
          label="Participants"
          rows={single('participants', 'Participants')}
          values={v}
          onChange={set}
          summary={peopleSummary('participants', 'Participant')}
          error={e.participants}
        />
      </Primary>
      <Refine cols="lg:grid-cols-4">
        <SelectField label="Budget per person" value={v.budget} onChange={(x) => set('budget', x)} options={BUDGET_OPTIONS} placeholder="Any budget" />
      </Refine>
    </>
  );
}

// ── SIGHTSEEING ────────────────────────────────────────────────────────────
export function SightseeingSearchFields({ values: v, errors: e, set, setLoc, pick }) {
  return (
    <>
      <Primary>
        <DestinationSelector
          wide
          label="Attraction"
          value={v.attraction || v.city || v.region || ''}
          onSelect={(id) => (id ? pick(id) : setLoc('city', v.city))}
          types={['region', 'city', 'attraction']}
          within={v.city || v.region || v.country || undefined}
          placeholder="Temples, tea estates, viewpoints…"
          error={e.attraction}
        />
        <DateSelector value={v.date} onChange={(x) => set('date', x)} error={e.date} />
        <TravellerSelector
          label="Visitors"
          rows={single('visitors', 'Visitors')}
          values={v}
          onChange={set}
          summary={peopleSummary('visitors', 'Visitor')}
          error={e.visitors}
        />
      </Primary>
      <Refine cols="lg:grid-cols-3">
        <CascadeSelect level="country" value={v.country} onChange={(id) => setLoc('country', id)} />
        <CascadeSelect level="region" label="State" parentId={v.country} value={v.region} onChange={(id) => setLoc('region', id)} />
        <CascadeSelect level="city" parentId={v.region} value={v.city} onChange={(id) => setLoc('city', id)} />
      </Refine>
    </>
  );
}

// ── HOMESTAYS ──────────────────────────────────────────────────────────────
export function HomestaySearchFields({ values: v, errors: e, set, pick }) {
  return (
    <Primary>
      <DestinationSelector
        value={v.destination}
        onSelect={(id) => pick(id)}
        experience="homestays"
        placeholder="Kudremukh, Coorg, Chikkamagaluru…"
        error={e.destination}
      />
      <DateSelector label="Check-in" value={v.checkin} onChange={(x) => set('checkin', x)} error={e.checkin} optionalHint="Required" />
      <DateSelector label="Check-out" value={v.checkout} min={v.checkin || undefined} onChange={(x) => set('checkout', x)} error={e.checkout} optionalHint="Required" />
      <TravellerSelector
        label="Guests & rooms"
        rows={[
          { key: 'guests', label: 'Guests', min: 1, max: 20 },
          { key: 'rooms', label: 'Rooms', min: 1, max: 10 }
        ]}
        values={v}
        onChange={set}
        summary={(x) => `${x.guests} guest${x.guests > 1 ? 's' : ''} · ${x.rooms} room${x.rooms > 1 ? 's' : ''}`}
        error={e.rooms || e.guests}
      />
    </Primary>
  );
}

// ── EXPLORE ────────────────────────────────────────────────────────────────
export function ExploreSearchFields({ values: v, errors: e, set, pick }) {
  return (
    <Primary>
      <DestinationSelector value={v.destination} onSelect={(id) => pick(id)} placeholder="Anywhere — try Karnataka" error={e.destination} />
      <SelectField
        label="Experience category"
        value={v.experience}
        onChange={(x) => set('experience', x)}
        options={EXPERIENCE_CATEGORY_OPTIONS}
        placeholder="All experiences"
        error={e.experience}
      />
      <SelectField label="Budget per person" value={v.budget} onChange={(x) => set('budget', x)} options={BUDGET_OPTIONS} placeholder="Any budget" />
      <DateSelector label="Travel date" value={v.date} onChange={(x) => set('date', x)} error={e.date} />
    </Primary>
  );
}

// ── INTERNATIONAL ──────────────────────────────────────────────────────────
export function InternationalSearchFields({ values: v, errors: e, set, setLoc, pick }) {
  return (
    <>
      <Primary>
        <CascadeSelect level="country" scope="international" value={v.country} onChange={(id) => setLoc('country', id)} error={e.country} />
        <DestinationSelector
          value={v.destination || v.city || ''}
          onSelect={(id) => (id ? pick(id) : setLoc('city', v.city))}
          types={['city', 'destination']}
          scope="international"
          within={v.region || v.country || undefined}
          placeholder="Everest Base Camp, Bali…"
          error={e.destination}
        />
        <DateSelector label="Departure" value={v.from} onChange={(x) => set('from', x)} error={e.from} />
        <DateSelector label="Return" value={v.to} min={v.from || undefined} onChange={(x) => set('to', x)} error={e.to} />
      </Primary>
      <Refine cols="lg:grid-cols-3">
        <CascadeSelect level="region" label="Region" parentId={v.country} value={v.region} onChange={(id) => setLoc('region', id)} />
        <CascadeSelect level="city" parentId={v.region || v.country} value={v.city} onChange={(id) => setLoc('city', id)} />
        <TravellerSelector
          label="Travellers"
          rows={single('travellers', 'Travellers')}
          values={v}
          onChange={set}
          summary={peopleSummary('travellers', 'Traveller')}
          error={e.travellers}
        />
      </Refine>
    </>
  );
}

export const FIELD_COMPONENTS = {
  trekking: TrekkingSearchFields,
  activities: ActivitySearchFields,
  sightseeing: SightseeingSearchFields,
  homestays: HomestaySearchFields,
  explore: ExploreSearchFields,
  international: InternationalSearchFields
};
