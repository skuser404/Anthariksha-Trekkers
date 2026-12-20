import React from 'react';

/**
 * 100% original inline vector illustrations & decorative headers for the
 * Anthariksha Trekkers Seasonal & Festival Experience Engine.
 * Zero external unlicensed art; inherits accessible currentColor & brand CSS vars.
 */
export function ThemeArtworkMotif({ motif = 'none', className = 'w-44 h-44' }) {
  switch (motif) {
    case 'christmas_tree_snow':
    case 'grand_holiday_combo':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="96" fill="currentColor" fillOpacity="0.09" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="5 5" />
          {/* Star crown */}
          <path d="M110 24L115 37L129 37L118 45L122 58L110 50L98 58L102 45L91 37L105 37Z" fill="#F2C864" />
          {/* Layered pine tiers */}
          <path d="M110 48L72 95H148L110 48Z" fill="#235742" stroke="#E5F2EC" strokeOpacity="0.6" strokeWidth="1.5" />
          <path d="M110 76L58 134H162L110 76Z" fill="#1B4635" stroke="#E5F2EC" strokeOpacity="0.6" strokeWidth="1.5" />
          <path d="M110 108L46 172H174L110 108Z" fill="#143628" stroke="#E5F2EC" strokeOpacity="0.6" strokeWidth="1.5" />
          <rect x="100" y="172" width="20" height="20" rx="3" fill="#6E472B" />
          {/* Baubles */}
          <circle cx="98" cy="84" r="5" fill="#E45858" />
          <circle cx="123" cy="115" r="5.5" fill="#F2C864" />
          <circle cx="85" cy="144" r="5.5" fill="#F2C864" />
          <circle cx="132" cy="154" r="6" fill="#E45858" />
          <circle cx="108" cy="138" r="4.5" fill="#8CD7F5" />
          {/* Snowflakes */}
          <circle cx="48" cy="58" r="3" fill="#FFFFFF" fillOpacity="0.85" />
          <circle cx="174" cy="70" r="2.5" fill="#FFFFFF" fillOpacity="0.75" />
          <circle cx="168" cy="135" r="3" fill="#FFFFFF" fillOpacity="0.65" />
        </svg>
      );

    case 'snowflakes_frost':
    case 'himalayan_peaks':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="him-ridge-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#94C5E8" stopOpacity="0.22" />
              <stop offset="1" stopColor="#1B3952" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="him-haze" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="1" stopColor="#DCEEF8" stopOpacity="0.32" />
            </linearGradient>
          </defs>
          <circle cx="110" cy="110" r="95" fill="url(#him-ridge-bg)" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.5" />
          {/* Distant background range */}
          <path d="M24 162 L58 118 L82 134 L118 88 L148 126 L174 108 L196 162 Z" fill="#18344B" fillOpacity="0.55" />
          {/* Main asymmetric alpine massif + rocky shadow face */}
          <path d="M28 168 L64 114 L84 82 L106 112 L124 128 L148 90 L170 118 L192 168 Z" fill="#234864" stroke="#E0F1FB" strokeOpacity="0.85" strokeWidth="1.4" />
          <path d="M84 82 L88 126 L124 128 L106 112 Z" fill="#163044" opacity="0.5" />
          <path d="M148 90 L150 132 L176 142 L170 118 Z" fill="#163044" opacity="0.5" />
          {/* Feathered snow cornices & ridges */}
          <path d="M84 82 L68 106 L79 102 L87 110 L96 101 L84 82 Z" fill="#F5FBFF" />
          <path d="M148 90 L134 114 L144 109 L152 117 L161 110 L148 90 Z" fill="#F5FBFF" />
          {/* Soft atmospheric valley haze */}
          <rect x="26" y="138" width="168" height="30" rx="12" fill="url(#him-haze)" />
          {/* Geometric snowflake */}
          <g stroke="#E6F4FD" strokeWidth="2" strokeLinecap="round">
            <line x1="158" y1="44" x2="158" y2="72" />
            <line x1="146" y1="51" x2="170" y2="65" />
            <line x1="170" y1="51" x2="146" y2="65" />
          </g>
          <path d="M46 66C68 50 96 44 124 48" stroke="#9AD2F5" strokeWidth="1.5" strokeDasharray="3 4" />
        </svg>
      );

    case 'christmas_gold_stars':
    case 'anniversary_crest':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="92" stroke="#E8C270" strokeOpacity="0.55" strokeWidth="1.5" />
          <circle cx="110" cy="110" r="78" stroke="#E8C270" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="4 4" />
          <path d="M110 38L122 86L170 98L122 110L110 158L98 110L50 98L98 86Z" fill="#E8C270" fillOpacity="0.22" stroke="#F4D58D" strokeWidth="1.8" />
          <path d="M62 162L98 122L118 142L144 112L168 162H62Z" fill="#F4D58D" fillOpacity="0.32" />
          <circle cx="165" cy="54" r="4" fill="#F4D58D" />
          <circle cx="56" cy="64" r="3" fill="#F4D58D" />
        </svg>
      );

    case 'fireworks_dawn':
    case 'countdown_fireworks':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="94" fill="currentColor" fillOpacity="0.08" />
          {/* Sky fireworks radial rays */}
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <line
              key={deg}
              x1="110"
              y1="92"
              x2="110"
              y2="42"
              stroke={deg % 60 === 0 ? '#F7C96B' : '#9ED8FF'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="6 6"
              transform={`rotate(${deg} 110 92)`}
            />
          ))}
          <circle cx="110" cy="92" r="10" fill="#FFE39E" />
          {/* Ridge silhouette */}
          <path d="M24 176L76 132L116 156L154 124L198 176H24Z" fill="#1C2747" stroke="#F7C96B" strokeOpacity="0.55" strokeWidth="1.4" />
        </svg>
      );

    case 'pongal_harvest_kolam':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="94" fill="#F6C86E" fillOpacity="0.12" stroke="#F6C86E" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Radiant Harvest Sun */}
          <circle cx="110" cy="64" r="24" fill="#F4B942" />
          {[-45, -22, 0, 22, 45].map((a) => (
            <line key={a} x1="110" y1="24" x2="110" y2="34" stroke="#F8D47C" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${a} 110 64)`} />
          ))}
          {/* Sugarcane stalks left & right */}
          <path d="M56 178L78 58" stroke="#85BE6B" strokeWidth="6" strokeLinecap="round" />
          <path d="M164 178L142 58" stroke="#85BE6B" strokeWidth="6" strokeLinecap="round" />
          {/* Traditional clay Pongal pot with overflowing milk/rice */}
          <ellipse cx="110" cy="148" rx="34" ry="28" fill="#B8562C" stroke="#FCE5C4" strokeWidth="1.5" />
          <rect x="86" y="112" width="48" height="12" rx="6" fill="#C96438" stroke="#FCE5C4" strokeWidth="1.2" />
          <path d="M90 112C95 102 103 102 110 107C118 100 128 104 130 113" fill="#FFFDF8" />
          {/* Kolam dots beneath */}
          <circle cx="110" cy="190" r="3" fill="#FCE5C4" />
          <circle cx="94" cy="190" r="2.5" fill="#FCE5C4" />
          <circle cx="126" cy="190" r="2.5" fill="#FCE5C4" />
        </svg>
      );

    case 'shivaratri_moon_trishul':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="94" fill="#A59FF5" fillOpacity="0.08" stroke="#C5C0FF" strokeOpacity="0.35" strokeWidth="1.4" />
          {/* Crescent Moon */}
          <path d="M150 48A30 30 0 1 0 176 92A23 23 0 1 1 150 48Z" fill="#EAE6FF" />
          {/* Sacred Trishul (minimal geometric trident + Damaru + Bilva line) */}
          <line x1="110" y1="50" x2="110" y2="178" stroke="#E5E1FF" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M84 64C84 94 96 104 110 104C124 104 136 94 136 64" stroke="#E5E1FF" strokeWidth="3" strokeLinecap="round" />
          <polygon points="110,40 105,53 115,53" fill="#E5E1FF" />
          <polygon points="84,56 79,67 89,67" fill="#E5E1FF" />
          <polygon points="136,56 131,67 141,67" fill="#E5E1FF" />
          {/* Horizontal sacred lines (Tripundra) */}
          <path d="M94 128H126M97 136H123M100 144H120" stroke="#C7C1FA" strokeWidth="2" strokeLinecap="round" />
          <circle cx="110" cy="136" r="2.8" fill="#F2B880" />
          {/* Temple Mountain base */}
          <path d="M40 182L84 150L110 165L136 150L180 182H40Z" fill="#2E325C" stroke="#C7C1FA" strokeOpacity="0.5" strokeWidth="1.2" />
        </svg>
      );

    case 'tricolour_chakra':
    case 'khadi_wheel_olive':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          {/* Tricolour sweeping arc */}
          <path d="M26 88C68 54 152 54 194 88" stroke="#F47A20" strokeWidth="10" strokeLinecap="round" />
          <path d="M26 110C68 76 152 76 194 110" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
          <path d="M26 132C68 98 152 98 194 132" stroke="#138808" strokeWidth="10" strokeLinecap="round" />
          {/* 24-spoke style Ashoka-inspired wheel badge */}
          <circle cx="110" cy="110" r="28" fill="#FFFFFF" fillOpacity="0.95" stroke="#15478F" strokeWidth="3" />
          <circle cx="110" cy="110" r="5" fill="#15478F" />
          {Array.from({ length: 12 }).map((_, idx) => (
            <line
              key={idx}
              x1="110"
              y1="84"
              x2="110"
              y2="136"
              stroke="#15478F"
              strokeWidth="1.4"
              transform={`rotate(${idx * 15} 110 110)`}
            />
          ))}
        </svg>
      );

    case 'diwali_diyas_toran':
    case 'royal_arch_diya':
    case 'navratri_garland':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="94" fill="#FFB347" fillOpacity="0.1" stroke="#F7C768" strokeOpacity="0.4" strokeWidth="1.5" />
          {/* Radiant Flame */}
          <path d="M110 48C124 72 130 92 110 116C90 92 96 72 110 48Z" fill="#FFA93A" />
          <path d="M110 68C118 82 120 96 110 110C100 96 102 82 110 68Z" fill="#FFF3B8" />
          {/* Clay Diya Bowl */}
          <path d="M60 124H160C156 154 136 168 110 168C84 168 64 154 60 124Z" fill="#BA5220" stroke="#F7C768" strokeWidth="1.8" />
          <ellipse cx="110" cy="124" rx="50" ry="7" fill="#D4662C" stroke="#F7C768" strokeWidth="1.2" />
          {/* Sparkles */}
          <circle cx="56" cy="68" r="3" fill="#FFE38E" />
          <circle cx="164" cy="70" r="3.5" fill="#FFE38E" />
          <circle cx="174" cy="114" r="2.5" fill="#FFE38E" />
        </svg>
      );

    case 'onam_pookalam':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="88" fill="#F2C864" fillOpacity="0.15" stroke="#E8B84B" strokeWidth="2" />
          <circle cx="110" cy="110" r="64" stroke="#E06D3B" strokeWidth="8" strokeDasharray="14 6" />
          <circle cx="110" cy="110" r="42" fill="#2A6F4E" stroke="#F6D574" strokeWidth="4" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <ellipse
              key={deg}
              cx="110"
              cy="64"
              rx="10"
              ry="16"
              fill={deg % 90 === 0 ? '#F6D574' : '#E06D3B'}
              transform={`rotate(${deg} 110 110)`}
            />
          ))}
          <circle cx="110" cy="110" r="14" fill="#FFF8E2" />
        </svg>
      );

    case 'holi_splashes':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="88" cy="96" r="46" fill="#E84B8A" fillOpacity="0.55" />
          <circle cx="136" cy="92" r="40" fill="#F5A623" fillOpacity="0.55" />
          <circle cx="116" cy="142" r="42" fill="#29B886" fillOpacity="0.5" />
          <circle cx="72" cy="144" r="24" fill="#46A6E8" fillOpacity="0.5" />
          <circle cx="164" cy="142" r="14" fill="#E84B8A" fillOpacity="0.7" />
          <circle cx="54" cy="64" r="10" fill="#F5A623" fillOpacity="0.75" />
          <circle cx="168" cy="56" r="8" fill="#29B886" fillOpacity="0.75" />
        </svg>
      );

    case 'monsoon_rain_cascades':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="92" fill="#63C0D9" fillOpacity="0.09" stroke="#89D7EB" strokeOpacity="0.32" strokeWidth="1.5" />
          {/* Cloud deck */}
          <path d="M58 104H162C173 104 180 96 180 86C180 76 172 68 162 69C157 52 142 42 124 44C108 45 96 54 91 66C85 63 76 64 70 70C58 72 48 80 48 92C48 99 52 104 58 104Z" fill="#E1F4FA" fillOpacity="0.9" />
          {/* Rain lines */}
          {[72, 96, 120, 144].map((x, idx) => (
            <line key={x} x1={x} y1={116 + (idx % 2) * 8} x2={x - 10} y2={148 + (idx % 2) * 8} stroke="#89D7EB" strokeWidth="2.5" strokeLinecap="round" />
          ))}
          {/* Emerald valley */}
          <path d="M36 178L88 138L128 164L162 142L192 178H36Z" fill="#1D5B54" />
        </svg>
      );

    case 'crescent_star_lantern':
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="90" stroke="#E8C670" strokeOpacity="0.4" strokeWidth="1.5" />
          <path d="M126 52A44 44 0 1 0 162 124A34 34 0 1 1 126 52Z" fill="#F2CE72" />
          <path d="M148 72L152 82L162 82L154 88L157 98L148 92L139 98L142 88L134 82L144 82Z" fill="#FFF0B8" />
          <path d="M54 172C54 142 82 128 110 128C138 128 166 142 166 172" stroke="#E8C670" strokeOpacity="0.5" strokeWidth="1.5" />
        </svg>
      );

    case 'sunrise_crest':
    case 'compass_globe':
    case 'spring_botanical':
    case 'autumn_foliage':
    default:
      return (
        <svg viewBox="0 0 220 220" className={className} fill="none" aria-hidden="true">
          <circle cx="110" cy="110" r="90" fill="currentColor" fillOpacity="0.07" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" />
          <circle cx="110" cy="84" r="24" fill="#F2BE5C" fillOpacity="0.9" />
          <path d="M34 166L86 106L122 140L154 98L188 166H34Z" fill="currentColor" fillOpacity="0.72" />
          <path d="M56 166L108 122L142 152L166 166H56Z" fill="#FFFFFF" fillOpacity="0.18" />
        </svg>
      );
  }
}

/**
 * Thin decorative festival/season header border strip that blends cleanly
 * inside MainHeader without obscuring links or failing contrast checks.
 */
export function ThemeHeaderStrip({ variant = 'standard' }) {
  if (!variant || variant === 'standard') return null;

  if (variant === 'tricolour_stripe') {
    return (
      <div className="h-[3px] w-full flex" aria-hidden="true">
        <span className="flex-1 bg-[#FF9933]" />
        <span className="flex-1 bg-white" />
        <span className="flex-1 bg-[#138808]" />
      </div>
    );
  }

  if (variant === 'holly_ribbon' || variant === 'grand_holiday_ribbon') {
    return (
      <div
        className="h-[2px] w-full"
        aria-hidden="true"
        style={{ background: 'linear-gradient(90deg, rgba(183,28,28,0.45) 0%, rgba(245,197,66,0.92) 35%, rgba(255,244,200,0.98) 50%, rgba(245,197,66,0.92) 65%, rgba(33,87,62,0.45) 100%)' }}
      />
    );
  }

  if (variant === 'kolam_border' || variant === 'kasavu_gold_bar' || variant === 'gold_filigree' || variant === 'emerald_crescent') {
    return (
      <div
        className="h-[3px] w-full"
        aria-hidden="true"
        style={{ background: 'linear-gradient(90deg, transparent, #D99B26 20%, #F2CE6B 50%, #D99B26 80%, transparent)' }}
      />
    );
  }

  if (variant === 'diya_garland' || variant === 'warm_amber') {
    return (
      <div
        className="h-[3px] w-full"
        aria-hidden="true"
        style={{ background: 'linear-gradient(90deg, #9E3B10, #E88B2B, #F8CB5B, #E88B2B, #9E3B10)' }}
      />
    );
  }

  if (variant === 'vibrant_spectrum') {
    return (
      <div
        className="h-[4px] w-full"
        aria-hidden="true"
        style={{ background: 'linear-gradient(90deg, #D93878, #F0932B, #25A576, #2980B9, #8E44AD)' }}
      />
    );
  }

  if (variant === 'frost_glass' || variant === 'monsoon_mist' || variant === 'midnight_starlight' || variant === 'moonlit_indigo') {
    return (
      <div
        className="h-[3px] w-full"
        aria-hidden="true"
        style={{ background: 'linear-gradient(90deg, rgba(130,196,238,0.2), rgba(154,218,255,0.85), rgba(130,196,238,0.2))' }}
      />
    );
  }

  return null;
}
