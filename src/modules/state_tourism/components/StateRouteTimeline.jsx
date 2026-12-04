import { Link } from 'react-router-dom';
import { Clock, MapPin, Navigation, Route, ArrowUpRight, BedDouble } from 'lucide-react';
import { getStateConfig, TOURISM_CATEGORY_MAP } from '../../../lib/stateTourism.js';

/**
 * Day-by-day geographic timeline, ordered road segments & Google Maps route links.
 */
export default function StateRouteTimeline({ stateCode = 'TN', itinerary, stopDestinations = {} }) {
  const cfg = getStateConfig(stateCode);
  const days = itinerary?.days || [];
  const segments = itinerary?.route_segments || [];

  return (
    <div className="space-y-10">
      {segments.length > 0 && (
        <section aria-labelledby="route-segments-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <span className="eyebrow-brand">Road &amp; Ghat Progression</span>
              <h2 id="route-segments-heading" className="serif mt-1 text-[24px] sm:text-[28px] font-medium text-forest-900">
                Segment-by-Segment Distance &amp; Drive Estimates
              </h2>
            </div>
            {itinerary.route_maps_url && (
              <a
                href={itinerary.route_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                <Navigation size={14} aria-hidden />
                View Ordered Route on Google Maps
                <ArrowUpRight size={14} aria-hidden />
              </a>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {segments.map((seg) => (
              <div key={seg.id || seg.segment_order} className="surface-card p-4">
                <div className="flex items-center justify-between gap-2 text-[11.5px] font-bold uppercase tracking-wider text-mountain-600">
                  <span className="inline-flex items-center gap-1">
                    <Route size={13} aria-hidden /> Leg {seg.segment_order}
                  </span>
                  <span>
                    {seg.distance_km_estimate ? `~${seg.distance_km_estimate} km` : 'Estimate'}{' '}
                    {seg.duration_estimate ? `· ${seg.duration_estimate}` : ''}
                  </span>
                </div>
                <p className="mt-2 text-[14.5px] font-bold text-forest-900">
                  {seg.from_label} → {seg.to_label}
                </p>
                {seg.road_highway && (
                  <p className="mt-1 text-[12px] font-semibold text-muted-strong">{seg.road_highway}</p>
                )}
                {seg.route_notes && (
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{seg.route_notes}</p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[12px] text-muted">
            Note: Distances and travel times are indicative estimates and vary with festival traffic, monsoon fog, and Forest check-post schedules.
          </p>
        </section>
      )}

      <section aria-labelledby="daywise-plan-heading" className="space-y-5">
        <div>
          <span className="eyebrow-brand">Chronological Day Plan</span>
          <h2 id="daywise-plan-heading" className="serif mt-1 text-[24px] sm:text-[28px] font-medium text-forest-900">
            Day-by-Day Ordered Schedule ({days.length} {days.length === 1 ? 'Day' : 'Days'})
          </h2>
        </div>

        <div className="space-y-5">
          {days.map((day) => (
            <article key={day.id || day.day_number} className="surface-card overflow-hidden">
              <div className="bg-surface-green/70 border-b border-line px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11.5px] font-extrabold uppercase tracking-[0.1em] text-mountain-600">
                    Day {day.day_number}
                  </span>
                  <h3 className="serif text-[20px] sm:text-[22px] font-medium text-forest-900 mt-0.5">
                    {day.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-forest-900">
                  {day.distance_km_estimate != null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 border border-line">
                      ~{day.distance_km_estimate} km {day.drive_time_estimate ? `(${day.drive_time_estimate})` : ''}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 border border-line">
                    <BedDouble size={13} className="text-mountain-600" aria-hidden />
                    {day.overnight_location}
                  </span>
                  {day.route_maps_url && (
                    <a
                      href={day.route_maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-forest-900 text-white px-3 py-1 hover:bg-forest-800 transition-colors"
                    >
                      <Navigation size={11} aria-hidden /> Day {day.day_number} Maps
                    </a>
                  )}
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {day.day_summary && (
                  <p className="text-[14.5px] leading-relaxed text-muted-strong mb-5">
                    {day.day_summary}
                  </p>
                )}

                <ol className="relative border-l-2 border-mountain-100 ml-3 space-y-5 pl-6">
                  {(day.stops || []).map((st) => {
                    const matchedDest = st.destination_slug ? stopDestinations[st.destination_slug] : null;
                    const catLabel = st.stop_category ? TOURISM_CATEGORY_MAP[st.stop_category]?.shortLabel : null;
                    return (
                      <li key={st.id || `${day.day_number}-${st.stop_order}`} className="relative">
                        <span
                          aria-hidden
                          className="absolute -left-[33px] top-0.5 h-6 w-6 rounded-full bg-forest-900 text-white text-[11px] font-bold grid place-items-center ring-4 ring-white"
                        >
                          {st.stop_order}
                        </span>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {matchedDest ? (
                              <Link
                                to={`${cfg.routePrefix}/destinations/${matchedDest.slug}`}
                                className="text-[16px] font-bold text-forest-900 hover:text-mountain-600 underline-offset-4 hover:underline"
                              >
                                {st.stop_name}
                              </Link>
                            ) : (
                              <span className="text-[16px] font-bold text-forest-900">{st.stop_name}</span>
                            )}
                            {catLabel && (
                              <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5 text-[11px] font-semibold text-mountain-600">
                                {catLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
                            {st.arrival_note && (
                              <span className="inline-flex items-center gap-1">
                                <Clock size={12} aria-hidden /> {st.arrival_note}
                              </span>
                            )}
                            {st.duration_note && (
                              <span className="inline-flex items-center gap-1 font-semibold text-charcoal">
                                <MapPin size={12} aria-hidden /> {st.duration_note}
                              </span>
                            )}
                          </div>
                        </div>
                        {st.activity_summary && (
                          <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                            {st.activity_summary}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
