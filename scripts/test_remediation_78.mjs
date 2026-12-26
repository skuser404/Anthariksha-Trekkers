/**
 * Comprehensive Regression & Acceptance Suite for Report 78 Remediation:
 *   - Synthetic With (₹2,500) vs Without (₹1,800) end-to-end client/service/PDF/admin checks
 *   - Invalid, disabled, unconfigured, missing, pre-111, tampered-price, stale-price & duplicate cases
 *   - Explicit authoritative campaign classification (zero ID substring matching)
 *   - BookingModal closeAll never traps user on unconfigured Without Transport
 *   - TrekItineraryPage Rules-of-Hooks, couponState.applied crash fix & offline-safe noindex guard
 *   - savePendingBookingTrek preserves variant & pricing metadata across OAuth redirect
 *   - Admin PriceEditor atomic RPC save (no second upsert overwrite) + optimistic concurrency
 *   - TicketCreationForm prefers server quote_final_paise over With-Transport catalogue fare
 *   - Honest neutral inclusions wording (no generic unverified meals/stay/permits defaults)
 *   - Unified trek_pricing tier priority (`default` > `standard` > newest) across cms/unifiedCatalog/SQL
 *
 * Run: node scripts/test_remediation_78.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Controllable in-memory Supabase stub (no network, no hosted calls).
globalThis.__r78RpcHandler = async () => ({ data: null, error: { code: 'PGRST202', message: 'stub missing' } });
globalThis.__r78Calls = [];
globalThis.__r78PlatformRpcHandler = async () => { throw Object.assign(new Error('stub missing'), { code: 'PGRST202' }); };
globalThis.__r78PlatformUpsertHandler = async () => { throw new Error('unexpected upsert'); };
globalThis.__r78PlatformInsertHandler = async () => ({});

const supabaseStub = `data:text/javascript,
export const supabaseEnabled = true;
export const supabase = {
  rpc: async (name, params) => {
    globalThis.__r78Calls.push({ kind: 'rpc', name, params });
    return await globalThis.__r78RpcHandler(name, params);
  },
  from: (table) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
  }),
  storage: {
    from: () => ({
      upload: async () => ({ error: null }),
      createSignedUrl: async () => ({ data: null, error: null })
    })
  },
  functions: {
    invoke: async () => ({ data: { ok: false, deliveryStatus: 'pending_provider_config' }, error: null })
  }
};
`;

const platformStub = `data:text/javascript,
export const platformClient = {
  isConfigured: () => true,
  repository: {
    rpc: async (name, params) => {
      globalThis.__r78Calls.push({ kind: 'platform_rpc', name, params });
      return await globalThis.__r78PlatformRpcHandler(name, params);
    },
    upsert: async (table, payload, opts) => {
      globalThis.__r78Calls.push({ kind: 'platform_upsert', table, payload, opts });
      return await globalThis.__r78PlatformUpsertHandler(table, payload, opts);
    },
    update: async (table, id, patch) => {
      globalThis.__r78Calls.push({ kind: 'platform_update', table, id, patch });
      return {};
    },
    insert: async (table, payload) => {
      globalThis.__r78Calls.push({ kind: 'platform_insert', table, payload });
      return await globalThis.__r78PlatformInsertHandler(table, payload);
    },
    list: async () => ({ data: [], error: null })
  }
};
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/supabase.js') || specifier === './supabase.js') {
      return { url: supabaseStub, shortCircuit: true };
    }
    if (specifier.includes('platformClient.js')) {
      return { url: platformStub, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
});

const { isCampaignVariantTrek, resolveTrekTransportOptions, isTransportOptionBookable } = await import('../src/lib/transportOptions.js');
const { buildBookingRequest } = await import('../src/lib/bookingRequest.js');
const { submitCustomerEnquiry, savePendingBookingTrek, readPendingBookingTrek, clearPendingBookingTrek } = await import('../src/lib/bookingService.js');
const { saveUnifiedPricingRecord } = await import('../src/admin/editors/useAdminCatalogue.js');
const { TREKS } = await import('../src/data/trekCatalog.js');
const { SEASONAL_EXPERIENCES } = await import('../src/data/seasonalCampaignCatalog.js');

// Minimal sessionStorage shim for Node
const store = new Map();
globalThis.window = {
  location: { pathname: '/experiences/kudremukh', search: '' },
  sessionStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  }
};

const baseForm = (over = {}) => ({
  customerName: 'Synthetic Trekker',
  customerEmail: 'trekker@example.test',
  contactPhone: '9876543210',
  departureDate: '2027-01-16',
  travellerCount: 1,
  pickupLocation: 'Base Camp',
  accommodationPref: 'standard_tent',
  transportPref: 'group_coach',
  packageVariant: 'without_transport',
  preferredChannel: 'email',
  whatsappCountryCode: '+91',
  whatsappNumber: '',
  emergencyContact: 'Friend 9876543211',
  specialRequests: '',
  travellers: [{ full_name: 'Synthetic Trekker', age: '28', gender: 'Female' }],
  ...over
});

const synthTrek = (over = {}) => ({
  id: 'kudremukh',
  name: 'Kudremukh Peak Trek',
  priceInr: 1800,
  packageOptionBookable: true,
  displayedUnitPricePaise: 180000,
  pricingTier: {
    with_transport_price_paise: 250000,
    without_transport_price_paise: 180000,
    with_transport_available: true,
    without_transport_available: true,
  },
  ...over
});

const pdfText = (pdfResult) => new TextDecoder('latin1').decode(pdfResult.bytes);

let passed = 0;
let failed = 0;
async function test(name, fn) {
  globalThis.__r78Calls = [];
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n  ${err?.stack || err}`);
  }
}

// ── 1. Synthetic ₹2,500 With vs ₹1,800 Without Transport E2E ─────────────────
await test('1. Regular trek + Without Transport (₹1,800): resolves, sends package_variant, forces self_arrival, PDF prints INR 1,800 (never 2,500)', async () => {
  globalThis.__r78RpcHandler = async (name, params) => {
    if (name === 'fn_resolve_trek_variant_price') {
      assert.equal(params.p_trek_id, 'kudremukh');
      assert.equal(params.p_variant, 'without_transport');
      return { data: { ok: true, package_variant: 'without_transport', unit_price_paise: 180000, final_amount_paise: 180000 }, error: null };
    }
    if (name === 'customer_submit_booking_request') {
      assert.equal(params.p_request.package_variant, 'without_transport');
      assert.equal(params.p_request.transport_pref, 'self_arrival');
      assert.ok(!Object.keys(params.p_request).some((k) => /amount|price|paise|total/i.test(k)), 'no client price sent');
      return {
        data: {
          ok: true, enquiry_id: 'e-wt-1', enquiry_ref: 'AT-ENQ-WT1',
          package_variant: 'without_transport',
          quote: { package_variant: 'without_transport', unit_price_paise: 180000, subtotal_paise: 180000, final_amount_paise: 180000 }
        },
        error: null
      };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  };
  const res = await submitCustomerEnquiry({
    user: { id: 'u-1' },
    trek: synthTrek(),
    form: baseForm({ packageVariant: 'without_transport', transportPref: 'group_coach' }),
    business: {},
    clientRequestId: '00000000-0000-4000-8000-000000000101',
    contact: { serviceConsent: false, marketingConsent: false }
  });
  assert.equal(res.package_variant, 'without_transport');
  assert.equal(res.quote.final_amount_paise, 180000);
  assert.equal(res.priceChanged, false);
  const txt = pdfText(res.pdfResult);
  assert.match(txt, /Without Transport/);
  assert.match(txt, /INR 1,800/);
  assert.doesNotMatch(txt, /INR 2,500/);
  assert.ok(!globalThis.__r78Calls.some((c) => c.name === 'customer_submit_booking_enquiry_variant'), 'regular trek must never call campaign RPC');
});

await test('2. Regular trek + With Transport (₹2,500): sends package_variant=with_transport, PDF prints INR 2,500', async () => {
  globalThis.__r78RpcHandler = async (name, params) => {
    if (name === 'customer_submit_booking_request') {
      assert.equal(params.p_request.package_variant, 'with_transport');
      assert.equal(params.p_request.transport_pref, 'group_coach');
      return {
        data: {
          ok: true, enquiry_id: 'e-w-1', enquiry_ref: 'AT-ENQ-W1',
          package_variant: 'with_transport',
          quote: { package_variant: 'with_transport', unit_price_paise: 250000, subtotal_paise: 250000, final_amount_paise: 250000 }
        },
        error: null
      };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  };
  const res = await submitCustomerEnquiry({
    user: { id: 'u-1' },
    trek: synthTrek({ priceInr: 2500, displayedUnitPricePaise: 250000 }),
    form: baseForm({ packageVariant: 'with_transport', transportPref: 'group_coach' }),
    business: {},
    clientRequestId: '00000000-0000-4000-8000-000000000102',
    contact: { serviceConsent: false, marketingConsent: false }
  });
  assert.equal(res.package_variant, 'with_transport');
  assert.match(pdfText(res.pdfResult), /INR 2,500/);
});

await test('3. Pre-111 database guard: fails closed when fn_resolve_trek_variant_price missing OR when Step-70 ignores variant', async () => {
  globalThis.__r78RpcHandler = async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find fn_resolve_trek_variant_price' } });
  await assert.rejects(
    () => submitCustomerEnquiry({
      user: { id: 'u-1' }, trek: synthTrek(), form: baseForm(),
      business: {}, contact: { serviceConsent: false, marketingConsent: false }
    }),
    /migration 111 pending/i
  );

  // Simulate Step-70 silently succeeding without returning package_variant
  globalThis.__r78RpcHandler = async (name) => {
    if (name === 'fn_resolve_trek_variant_price') {
      return { data: { ok: true, package_variant: 'without_transport', unit_price_paise: 180000 }, error: null };
    }
    return { data: { ok: true, enquiry_id: 'e-stale', enquiry_ref: 'AT-ENQ-S', quote: { final_amount_paise: 250000 } }, error: null };
  };
  await assert.rejects(
    () => submitCustomerEnquiry({
      user: { id: 'u-1' }, trek: synthTrek(), form: baseForm(),
      business: {}, contact: { serviceConsent: false, marketingConsent: false }
    }),
    /did not confirm the Without Transport variant/i
  );
});

await test('4. Stale client price & tampered client price: server quote wins (₹1,950 replaces stale ₹1,800) and client price is never sent', async () => {
  globalThis.__r78RpcHandler = async (name, params) => {
    if (name === 'fn_resolve_trek_variant_price') {
      return { data: { ok: true, package_variant: 'without_transport', unit_price_paise: 195000 }, error: null };
    }
    if (name === 'customer_submit_booking_request') {
      assert.ok(!Object.keys(params.p_request).some((k) => /amount|price|paise|total/i.test(k)));
      return {
        data: {
          ok: true, enquiry_id: 'e-upd', enquiry_ref: 'AT-ENQ-U1',
          package_variant: 'without_transport',
          quote: { package_variant: 'without_transport', unit_price_paise: 195000, subtotal_paise: 195000, final_amount_paise: 195000 }
        },
        error: null
      };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  };
  const res = await submitCustomerEnquiry({
    user: { id: 'u-1' },
    trek: synthTrek({ priceInr: 1, displayedUnitPricePaise: 180000 }), // tampered priceInr=1, stale displayed=1800
    form: baseForm(),
    business: {},
    contact: { serviceConsent: false, marketingConsent: false }
  });
  assert.equal(res.priceChanged, true);
  assert.equal(res.previousUnitPricePaise, 180000);
  assert.equal(res.authoritativeUnitPricePaise, 195000);
  assert.match(pdfText(res.pdfResult), /INR 1,950/);
  assert.doesNotMatch(pdfText(res.pdfResult), /INR 1\b(?!,950)/);
});

await test('5. Invalid variant, disabled option & unconfigured price are rejected before booking RPC', async () => {
  await assert.rejects(
    () => submitCustomerEnquiry({
      user: { id: 'u-1' }, trek: synthTrek(), form: baseForm({ packageVariant: 'helicopter' }),
      business: {}, contact: { serviceConsent: false, marketingConsent: false }
    }),
    /Invalid package transport option/i
  );
  await assert.rejects(
    () => submitCustomerEnquiry({
      user: { id: 'u-1' }, trek: synthTrek({ packageOptionBookable: false }), form: baseForm({ packageVariant: 'without_transport' }),
      business: {}, contact: { serviceConsent: false, marketingConsent: false }
    }),
    /not configured/i
  );
  await assert.rejects(
    () => submitCustomerEnquiry({
      user: { id: 'u-1' }, trek: synthTrek({ pricingTier: { without_transport_price_paise: null } }), form: baseForm({ packageVariant: 'without_transport' }),
      business: {}, contact: { serviceConsent: false, marketingConsent: false }
    }),
    /not configured/i
  );
  assert.equal(globalThis.__r78Calls.length, 0);
});

await test('6. Explicit campaign classification never matches ID substrings (Gokarna NY27 & malformed IDs stay non-campaign)', () => {
  for (const id of ['kudremukh', 'gokarna-beachside-new-year-2027', 'kudremukh-new-year-2027', 'new-year-2027-fake']) {
    assert.equal(isCampaignVariantTrek({ id }), false, id);
  }
  assert.equal(isCampaignVariantTrek({ id: 'custom-pkg', isCampaignVariant: true }), true);
  assert.equal(isCampaignVariantTrek({ id: 'custom-pkg', variantPricing: { isCampaignPackage: true } }), true);
  assert.equal(isCampaignVariantTrek({ id: 'custom-pkg', serverPackages: [{ package_id: 'p1' }] }), true);
  const nySrc = read('src/modules/design_team/home/NewYear2027CampaignSection.jsx');
  assert.match(nySrc, /isCampaignVariant:\s*card\.hasServerPackages/);
  assert.match(nySrc, /isCampaignPackage:\s*card\.hasServerPackages/);
});

await test('7. buildBookingRequest persists package_variant & forces self_arrival for without_transport', () => {
  const reqWt = buildBookingRequest({
    trek: { id: 'kudremukh', name: 'Kudremukh' },
    form: baseForm({ packageVariant: 'without_transport', transportPref: 'group_coach' }),
    clientRequestId: '00000000-0000-4000-8000-000000000109'
  });
  assert.equal(reqWt.package_variant, 'without_transport');
  assert.equal(reqWt.transport_pref, 'self_arrival');
  const reqNone = buildBookingRequest({
    trek: { id: 'kudremukh', name: 'Kudremukh' },
    form: baseForm({ packageVariant: null, transportPref: 'group_coach' }),
    clientRequestId: '00000000-0000-4000-8000-000000000110'
  });
  assert.equal(reqNone.package_variant, null);
  assert.equal(reqNone.transport_pref, 'group_coach');
});

await test('8. savePendingBookingTrek preserves variant & pricing metadata across OAuth redirect', () => {
  clearPendingBookingTrek();
  savePendingBookingTrek(synthTrek({ packageVariant: 'without_transport', isCampaignVariant: false, transportDetails: 'Base camp info', selfArrivalReportingPoint: 'Mullodi' }));
  const restored = readPendingBookingTrek();
  assert.equal(restored.packageVariant, 'without_transport');
  assert.equal(restored.pricingTier.without_transport_price_paise, 180000);
  assert.equal(restored.pricingTier.with_transport_price_paise, 250000);
  assert.equal(restored.packageOptionBookable, true);
  assert.equal(restored.selfArrivalReportingPoint, 'Mullodi');
  clearPendingBookingTrek();
});

// ── 2. Admin PriceEditor Atomic Save & No Post-RPC Overwrite ─────────────────
await test('9. saveUnifiedPricingRecord uses single atomic RPC (zero subsequent client trek_pricing upsert)', async () => {
  globalThis.__r78PlatformRpcHandler = async (name, params) => {
    assert.equal(name, 'admin_save_trek_pricing_with_variants');
    assert.equal(params.p_payload.with_transport_price_paise, 250000);
    assert.equal(params.p_payload.without_transport_price_paise, 180000);
    assert.equal(params.p_payload.expected_updated_at, '2026-12-23T10:00:00.000Z');
    return { ok: true, atomic: true, updated_at: '2026-12-23T10:05:00.000Z' };
  };
  const res = await saveUnifiedPricingRecord(
    { id: 'kudremukh', name: 'Kudremukh', price: 2500 },
    { status: 'available', startingPrice: '2500', withTransportPrice: '2500', withoutTransportPrice: '1800', currency: 'INR', priceUnit: 'per_person' },
    { expectedUpdatedAt: '2026-12-23T10:00:00.000Z' }
  );
  assert.equal(res.atomic, true);
  assert.equal(res.variantsSaved, true);
  assert.equal(globalThis.__r78Calls.length, 1, 'must execute exactly ONE atomic RPC call');
  assert.equal(globalThis.__r78Calls[0].kind, 'platform_rpc');
});

await test('10. saveUnifiedPricingRecord rejects invalid variant price, surfaces 40001 conflict, and warns on pre-111 fallback', async () => {
  await assert.rejects(
    () => saveUnifiedPricingRecord({ id: 'kudremukh', name: 'Kudremukh' }, { status: 'available', startingPrice: '2500', withoutTransportPrice: '-50', currency: 'INR', priceUnit: 'per_person' }),
    /positive amount/i
  );
  globalThis.__r78PlatformRpcHandler = async () => { throw Object.assign(new Error('Pricing was updated by another administrator.'), { code: '40001' }); };
  await assert.rejects(
    () => saveUnifiedPricingRecord({ id: 'kudremukh', name: 'Kudremukh' }, { status: 'available', startingPrice: '2500', withoutTransportPrice: '1800', currency: 'INR', priceUnit: 'per_person' }),
    /another administrator/i
  );
  globalThis.__r78PlatformRpcHandler = async (name) => {
    if (name === 'admin_save_trek_pricing_with_variants') throw Object.assign(new Error('Could not find function'), { code: 'PGRST202' });
    return { ok: true };
  };
  const fb = await saveUnifiedPricingRecord({ id: 'kudremukh', name: 'Kudremukh' }, { status: 'available', startingPrice: '2500', withoutTransportPrice: '1800', currency: 'INR', priceUnit: 'per_person' });
  assert.equal(fb.variantsSaved, false);
  assert.match(fb.warning, /migration 111 pending/i);
  assert.ok(!globalThis.__r78Calls.some((c) => c.kind === 'platform_upsert'), 'never perform post-RPC client upsert overwrite');
});

// ── 3. UI Bug Fixes, Offline SEO, Honest Inclusions & Tier Consistency ───────
await test('11. BookingModal closeAll never traps user; TrekItineraryPage fixes Rules-of-Hooks, applied crash & offline noindex', () => {
  const bm = read('src/components/BookingModal.jsx');
  const closeFn = bm.slice(bm.indexOf('const closeAll = () =>'), bm.indexOf('const whatsappUrl ='));
  assert.doesNotMatch(closeFn, /activeOptionBookable/, 'closeAll must ALWAYS allow closing modal');

  const tip = read('src/modules/design_team/pages/TrekItineraryPage.jsx');
  assert.doesNotMatch(tip, /\{applied\?\.coupon_code\}/, 'undefined applied crash must be fixed');
  assert.match(tip, /couponState\.applied\?\.coupon_code/);
  const seoJs = read('src/lib/seo.js');
  assert.match(tip, /useTrekPageSeo\(slug, Boolean\(detail\), isLive\)/, 'TrekItineraryPage must wire unified useTrekPageSeo');
  assert.doesNotMatch(tip, /data-trek-guard/, 'duplicate inline guard must be removed once unified with Sprint A seo.js');
  assert.match(seoJs, /UNCONFIRMED_TREK_SEO/, 'unknown/unconfirmed trek slugs must default to noindex, follow even offline');
  assert.match(seoJs, /meta\[property="og:url"\]/, 'og:url must be cleaned up when canonical is null');
  const hookIdx = tip.indexOf('const transportOptions = useMemo(');
  const earlyReturnIdx = tip.indexOf('if (loading && !detail)');
  assert.ok(hookIdx > 0 && hookIdx < earlyReturnIdx, 'useMemo hooks must run unconditionally above early returns');
});

await test('12. TicketCreationForm prefers server quote_final_paise; cms/unifiedCatalog/PriceEditor/SQL 111 share default>standard priority', () => {
  const tcf = read('src/admin/modules/TicketCreationForm.jsx');
  assert.match(tcf, /preselectedEnquiry\.quote_final_paise/);
  assert.match(tcf, /preselectedEnquiry\.package_variant !== 'without_transport'/);

  const cms = read('src/lib/cms.js');
  const uc = read('src/lib/unifiedCatalog.js');
  const pe = read('src/admin/editors/PriceEditor.jsx');
  const s111 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql');
  assert.match(cms, /tier_key === 'default' \? 2 : row\?\.tier_key === 'standard' \? 1 : 0/);
  assert.match(uc, /tier_key === 'default' \? 2 : row\?\.tier_key === 'standard' \? 1 : 0/);
  assert.match(pe, /p\.tier_key === 'default'/);
  assert.match(s111, /order by \(tier_key = 'default'\) desc, \(tier_key = 'standard'\) desc, updated_at desc/);
});

await test('13. Generic unverified default inclusion claims removed from transportOptions, seasonalCampaignCatalog & HomestaysPage', () => {
  const to = read('src/lib/transportOptions.js');
  assert.doesNotMatch(to, /Round-trip group transport included along with trek, meals, stay & permits/i);
  const scc = read('src/data/seasonalCampaignCatalog.js');
  assert.doesNotMatch(scc, /\['Transport \(With Transport variant\)', 'Meals', 'Mullodi Homestay', 'Permits', 'Trek Lead'\]/);
  const hp = read('src/modules/design_team/pages/HomestaysPage.jsx');
  assert.doesNotMatch(hp, /Traditional trail meals included/);
  assert.doesNotMatch(hp, /Local village homestay accommodation/);
  assert.equal(TREKS.length, 25);
  assert.ok(SEASONAL_EXPERIENCES.some((x) => x.id === 'kudremukh-new-year-2027'));
});

await test('14. SQL 110 & 110R match Step-45 TABLE signature, customer-only ratings, 1-dp rounding & repeated-rollback safety', () => {
  const s110 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql');
  const r110 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql');
  assert.match(s110, /returns table \(trek_id text, average_rating numeric, review_count integer\)/);
  assert.match(s110, /and t\.source = 'customer'/);
  assert.match(s110, /round\(avg\(t\.rating\)::numeric, 1\)/);
  assert.match(s110, /and deleted_at is null/);
  assert.match(r110, /returns table \(trek_id text, average_rating numeric, review_count integer\)/);
  assert.match(r110, /and t\.source = 'customer'/);
  assert.doesNotMatch(r110, /if exists \(\s*select 1 from information_schema\.columns[\s\S]{0,120}deleted_at/i, '110R must check moderation_status directly on repeated runs');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
