import QRCode from 'https://esm.sh/qrcode@1.5.4';
import { createAnvilPairingHandler } from '../_shared/anvil-pairing-handler.ts';

const origins = (Deno.env.get('ANVIL_PAIRING_ALLOWED_ORIGINS') || 'https://podcastersforge.com').split(',').map(value => value.trim()).filter(Boolean);
Deno.serve(createAnvilPairingHandler({
  supabaseUrl: Deno.env.get('SUPABASE_URL') || '',
  serviceRoleKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  allowedOrigins: origins,
  renderQr: url => QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', width: 320 }),
}));
