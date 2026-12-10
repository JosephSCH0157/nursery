/** Deployment configuration is the sole destination authority. Never derive
 * Stripe return destinations from request bodies, Origin, Host or Referer. */
export function canonicalBillingDestinations(configuredOrigin?: string | null) {
  const origin = new URL(configuredOrigin?.trim() || 'https://podcastersforge.com');
  if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash
    || (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname))))
    throw new Error('billing_destination_configuration_invalid');
  return {
    successUrl: new URL('/app/subscriptions?checkout=success', origin.origin).href,
    cancelUrl: new URL('/app/subscriptions?checkout=canceled', origin.origin).href,
    returnUrl: new URL('/app/subscriptions', origin.origin).href,
  };
}

/** Called only after the existing scoped funding claim has been authorized.
 * Carry its identifiers back to the billing UI without accepting a URL. */
export function withAuthorizedHammerFunding(destination: string, context: { workspaceId: string; workpieceId: string }) {
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  if (!uuid.test(context.workspaceId) || !uuid.test(context.workpieceId)) throw new Error('invalid_scoped_funding_identity');
  const url = new URL(destination);
  url.searchParams.set('funding','required');
  url.searchParams.set('workspace_id',context.workspaceId);
  url.searchParams.set('workpiece_id',context.workpieceId);
  url.searchParams.set('route_code','hammer.transcript_prep');
  const returnTo = new URL('/app/hammer/editor', url.origin);
  returnTo.searchParams.set('workspace_id', context.workspaceId);
  returnTo.searchParams.set('workpiece_id', context.workpieceId);
  url.searchParams.set('return_to', `${returnTo.pathname}${returnTo.search}`);
  return url.href;
}
