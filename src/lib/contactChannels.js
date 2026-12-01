/**
 * Pure: turns Website CMS → Site settings (support_phone, whatsapp_phone,
 * instagram_url, contact_email) into public contact links. A channel is null
 * when it is not configured, so callers hide it instead of linking nowhere.
 * No React, no network — unit-tested in scripts/test_site.mjs.
 */
export function contactChannels(settings) {
  const phone = String(settings?.support_phone || '').trim();
  const phoneDial = phone.replace(/[^\d+]/g, '');
  const phoneOk = phoneDial.replace(/\D/g, '').length >= 8;
  const wa = String(settings?.whatsapp_phone || '').replace(/\D/g, '');
  const waOk = wa.length >= 8;
  return {
    phoneDisplay: phoneOk ? phone : null,
    phoneHref: phoneOk ? `tel:${phoneDial}` : null,
    waNumber: waOk ? wa : null,
    whatsappHref: waOk ? `https://wa.me/${wa}` : null,
    instagram: settings?.instagram_url || null,
    email: settings?.contact_email || null
  };
}
