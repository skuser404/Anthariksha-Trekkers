/**
 * Supabase Edge Function: whatsapp-messaging (Deno entry point).
 * OFF by default. See supabase/functions/whatsapp-messaging/README.md for activation.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleWhatsAppRequest } from './handler.ts';

Deno.serve((req) =>
  handleWhatsAppRequest(req, {
    createClient,
    getEnv: (k: string) => Deno.env.get(k),
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init)
  })
);
