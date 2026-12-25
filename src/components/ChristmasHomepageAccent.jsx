import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Sparkles, Snowflake, ArrowRight } from 'lucide-react';
import { DEFAULT_CHRISTMAS_CONFIG, isChristmasAnnouncementRecord, isChristmasWindowActive, isAnnouncementLive } from '../lib/announcements.js';
import { useSiteAnnouncements } from '../hooks/useSiteAnnouncements.js';

const FLAKES = [
  { left: '6%', size: 12, delay: 0, dur: 9 },
  { left: '19%', size: 10, delay: 1.4, dur: 11 },
  { left: '34%', size: 14, delay: 0.6, dur: 10 },
  { left: '52%', size: 9, delay: 2.1, dur: 12 },
  { left: '68%', size: 13, delay: 0.9, dur: 9.5 },
  { left: '83%', size: 10, delay: 1.8, dur: 11.5 },
  { left: '94%', size: 12, delay: 0.3, dur: 10.5 }
];

/**
 * Tasteful, temporary Christmas celebration band shown ONLY on the homepage.
 * Automatically disables after DEFAULT_CHRISTMAS_CONFIG.ends_at (2026-12-27 IST)
 * or whenever an administrator hides/expires the Christmas announcement row.
 * Respects reduced-motion preferences and Anthariksha Trekkers brand typography.
 */
export default function ChristmasHomepageAccent() {
  const prefersReduced = useReducedMotion();
  const { rawRows } = useSiteAnnouncements();

  const christmasState = useMemo(() => {
    const now = Date.now();
    const adminRow = (rawRows || []).find(isChristmasAnnouncementRecord) || null;
    if (adminRow) {
      const live = isAnnouncementLive(adminRow, now);
      if (!live) return { active: false, data: null };
      return {
        active: true,
        data: {
          title: adminRow.title || DEFAULT_CHRISTMAS_CONFIG.title,
          eyebrow: DEFAULT_CHRISTMAS_CONFIG.eyebrow,
          body: adminRow.body || DEFAULT_CHRISTMAS_CONFIG.body,
          link_url: adminRow.link_url || DEFAULT_CHRISTMAS_CONFIG.link_url,
          link_label: adminRow.link_label || DEFAULT_CHRISTMAS_CONFIG.link_label
        }
      };
    }
    if (!isChristmasWindowActive(now)) return { active: false, data: null };
    return { active: true, data: DEFAULT_CHRISTMAS_CONFIG };
  }, [rawRows]);

  if (!christmasState.active || !christmasState.data) return null;
  const { data } = christmasState;

  return (
    <section
      data-testid="christmas-homepage-accent"
      aria-label="Christmas celebration greeting"
      className="relative overflow-hidden border-y border-[#C59B43]/35 bg-[#0E241C] text-white"
    >
      {/* Subtle festive crimson/gold top hairline */}
      <div className="h-[2px] w-full bg-gradient-to-r from-[#9E2A2B] via-[#E6C265] to-[#9E2A2B]" aria-hidden />

      {/* Delicate animated snowflakes (hidden when reduced-motion is preferred) */}
      {!prefersReduced && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {FLAKES.map((f, i) => (
            <motion.span
              key={i}
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 150, opacity: [0, 0.38, 0.25, 0] }}
              transition={{ duration: f.dur, repeat: Infinity, delay: f.delay, ease: 'linear' }}
              style={{ left: f.left }}
              className="absolute top-0 text-[#F0C75E]/60"
            >
              <Snowflake size={f.size} strokeWidth={1.5} />
            </motion.span>
          ))}
        </div>
      )}

      <div className="relative max-w-[1400px] mx-auto px-5 sm:px-6 lg:px-10 py-6 sm:py-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="h-11 w-11 shrink-0 rounded-full bg-[#9E2A2B]/85 ring-2 ring-[#F0C75E]/55 grid place-items-center text-[#F6E6B8] shadow-md">
            <Sparkles size={19} aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#F0C75E]">
              {data.eyebrow}
            </div>
            <h2 className="serif mt-0.5 text-2xl sm:text-[28px] font-medium leading-tight tracking-tight text-white">
              {data.title}
            </h2>
            <p className="mt-1 text-[13px] sm:text-[13.5px] text-white/80 max-w-2xl leading-relaxed">
              {data.body}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {data.link_url && (
            <Link
              to={data.link_url}
              className="inline-flex items-center gap-2 rounded-full bg-[#F0C75E] px-5 py-2.5 text-[13px] font-bold text-[#0E241C] hover:bg-[#F6D782] transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>{data.link_label || 'Explore Treks'}</span>
              <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
