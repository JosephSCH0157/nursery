export type FinancialEnvironment = "test" | "live";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string } | null }>;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

export async function readTrustedFinancialEnvironment(
  tongsRpc: RpcClient,
): Promise<FinancialEnvironment> {
  const { data, error } = await tongsRpc.rpc("read_financial_runtime_environment");
  if (error) throw new Error(`Financial environment unavailable: ${error.message ?? "unknown error"}`);
  const row = record(data);
  const environment = row.financial_environment;
  if (environment !== "test" && environment !== "live") {
    throw new Error("Financial environment unavailable: invalid server configuration");
  }
  return environment;
}

export function assertStripeModeMatchesEnvironment(
  environment: FinancialEnvironment,
  livemode: boolean,
): void {
  const stripeEnvironment: FinancialEnvironment = livemode ? "live" : "test";
  if (stripeEnvironment !== environment) {
    throw new Error("Stripe object mode does not match the active financial environment");
  }
}

/** New purchases use the current offer, never a historical fulfillment alias. */
export class CreditPackPurchaseAuthorityError extends Error {
  constructor(readonly status: 400 | 403, message: string) { super(message); }
}

export async function assertCreditPackPurchaseAuthority(
  client: RpcClient,
  environment: FinancialEnvironment,
  priceId: string,
  offer: { testPriceId: string; livePriceId: string },
): Promise<void> {
  if (priceId !== (environment === "live" ? offer.livePriceId : offer.testPriceId)) {
    throw new CreditPackPurchaseAuthorityError(400, "Historical Forge Credit prices cannot be used for new purchases.");
  }
  const { data, error } = await client.rpc("read_credit_pack_purchase_availability");
  if (error || record(data).purchase_enabled !== true || record(data).financial_environment !== environment) {
    throw new CreditPackPurchaseAuthorityError(403, "FORGE_CREDIT_PURCHASES_UNAVAILABLE");
  }
}
