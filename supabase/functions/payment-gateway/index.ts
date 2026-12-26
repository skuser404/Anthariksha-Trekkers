/**
 * Supabase Edge Function: payment-gateway (Deno entry point).
 * OFF by default. See supabase/functions/payment-gateway/README.md for activation.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handlePaymentGatewayRequest } from './handler.ts';

const buckets = new Map<string, number[]>();
function checkRateLimit(key: string, max = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, tsList] of buckets) {
      const alive = tsList.filter((t) => now - t < windowMs);
      if (alive.length === 0) buckets.delete(k);
      else buckets.set(k, alive);
    }
    if (buckets.size > 5000) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
  }
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  return true;
}

Deno.serve((req) =>
  handlePaymentGatewayRequest(req, {
    createClient,
    getEnv: (k: string) => Deno.env.get(k),
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
    checkRateLimit
  })
);
