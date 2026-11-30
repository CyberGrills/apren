import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  PaymentProvider,
  ProviderCheckout,
  ProviderReceipt,
  ProviderRefund,
} from './provider.ts';
import { parseProviderJson } from './provider.ts';

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('OPay returned an invalid response.');
  return value as JsonRecord;
};
const text = (value: unknown, field: string): string => {
  if (typeof value !== 'string' || !value || value.length > 1000)
    throw new Error(`OPay returned an invalid ${field}.`);
  return value;
};
function integer(value: unknown, field: string): number {
  const token = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof token !== 'string' || !/^(0|[1-9]\\d{0,15})$/.test(token))
    throw new Error(`OPay returned an invalid ${field}.`);
  const amount = BigInt(token);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error(`OPay returned an invalid ${field}.`);
  return Number(amount);
}
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as JsonRecord).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, sorted(item)]),
    );
  }
  return value;
}
function safeUrl(value: string, origins: string[]): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || !origins.includes(url.origin))
    throw new Error('OPay returned an unexpected cashier destination.');
  return url.href;
}
export interface OpayCallbackPayload {
  amount: string;
  currency: string;
  reference: string;
  refunded: boolean;
  status: string;
  timestamp: string;
  token: string;
  transactionId: string;
  country?: string;
}
export function validOpayCallback(
  payload: OpayCallbackPayload,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!secret || !signature || !/^[a-fA-F0-9]{128}$/.test(signature)) return false;
  const fields = [
    payload.amount, payload.currency, payload.reference, payload.status,
    payload.timestamp, payload.token ?? '', payload.transactionId,
  ];
  if (fields.some((value) => typeof value !== 'string' || /["\\{}]/.test(value))) return false;
  if (typeof payload.refunded !== 'boolean') return false;
  const canonical = `{Amount:"${payload.amount}",Currency:"${payload.currency}",Reference:"${payload.reference}",Refunded:${payload.refunded ? 't' : 'f'},Status:"${payload.status}",Timestamp:"${payload.timestamp}",Token:"${payload.token ?? ''}",TransactionID:"${payload.transactionId}"}`;
  const expected = createHmac('sha3-512', secret).update(canonical).digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/**
 * OPay hosted cashier sandbox adapter. It intentionally has no production endpoint.
 * OPay's published cashier docs do not establish merchant subaccount settlement;
 * this adapter therefore cannot prove partner settlement or execute refunds.
 */
export class OpaySandboxProvider implements PaymentProvider {
  mode = 'opay' as const;
  private publicKey: string;
  private secretKey: string;
  private merchantId: string;
  private callbackUrl: string;
  private transport: typeof fetch;

  constructor(
    options: {
      publicKey: string;
      secretKey: string;
      merchantId: string;
      callbackUrl: string;
      transport?: typeof fetch;
    },
  ) {
    this.publicKey = options.publicKey;
    this.secretKey = options.secretKey;
    this.merchantId = options.merchantId;
    this.callbackUrl = options.callbackUrl;
    this.transport = options.transport ?? fetch;
    if (!this.publicKey || !this.secretKey || !/^\\d{8,20}$/.test(this.merchantId))
      throw new Error('OPay sandbox credentials are incomplete.');
    const callback = new URL(this.callbackUrl);
    if (callback.protocol !== 'https:' || callback.username || callback.password)
      throw new Error('OPay sandbox callback URL must be HTTPS.');
  }

  private async request(path: string, body: JsonRecord, auth: 'public' | 'signature'): Promise<JsonRecord> {
    const serialized = JSON.stringify(body);
    const signature = createHmac('sha512', this.secretKey)
      .update(JSON.stringify(sorted(body)))
      .digest('hex');
    const response = await this.transport(
      `https://sandboxapi.opaycheckout.com/api/v1/international${path}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth === 'public' ? this.publicKey : signature}`,
          MerchantId: this.merchantId,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: serialized,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      },
    );
    const result = record(parseProviderJson(await response.text()));
    if (!response.ok || result.code !== '00000')
      throw new Error('OPay sandbox request did not succeed; reconcile the payment before retrying.');
    return result;
  }

  async checkout(input: ProviderCheckout): Promise<string> {
    if (input.currency !== 'NGN') throw new Error('OPay sandbox checkout currently requires NGN.');
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error('Invalid OPay checkout amount.');
    if (input.subaccountId !== this.merchantId)
      throw new Error('OPay sandbox merchant mapping does not match the configured merchant.');
    const returnUrl = new URL(input.redirectUrl);
    if (returnUrl.protocol !== 'https:' || returnUrl.username || returnUrl.password)
      throw new Error('OPay return URL must be HTTPS.');
    const remaining = input.expiresAt ? Date.parse(input.expiresAt) - Date.now() : 30 * 60000;
    if (!Number.isFinite(remaining) || remaining < 60000)
      throw new Error('The reservation hold is too close to expiry for OPay checkout.');
    const expireAt = Math.max(1, Math.min(30, Math.floor(remaining / 60000)));
    const result = await this.request('/cashier/create', {
      country: 'NG',
      reference: input.reference,
      amount: { total: input.amountMinor, currency: 'NGN' },
      returnUrl: returnUrl.href,
      cancelUrl: returnUrl.href,
      callbackUrl: this.callbackUrl,
      expireAt,
      userInfo: {
        userEmail: input.email,
        userName: input.displayName,
      },
      productList: [{
        productId: input.reference,
        name: '7EVEN hospitality reservation',
        description: 'Reservation payment',
        price: input.amountMinor,
        quantity: 1,
      }],
    }, 'public');
    const data = record(result.data);
    if (data.reference !== input.reference)
      throw new Error('OPay returned a different merchant reference.');
    return safeUrl(text(data.cashierUrl, 'cashier URL'), ['https://sandboxcashier.opaycheckout.com']);
  }

  async verify(reference: string, transactionId?: string): Promise<ProviderReceipt> {
    if (!/^[A-Za-z0-9._-]{1,150}$/.test(reference))
      throw new Error('Invalid OPay merchant reference.');
    const result = await this.request('/cashier/status', { country: 'NG', reference }, 'signature');
    const data = record(result.data);
    if (data.reference !== reference)
      throw new Error('OPay status response returned a different merchant reference.');
    const id = text(data.orderNo, 'transaction identifier');
    if (transactionId && id !== transactionId)
      throw new Error('OPay status response returned a different transaction identifier.');
    const amount = record(data.amount);
    const currency = text(amount.currency, 'currency');
    const amountMinor = integer(amount.total, 'amount');
    const status = text(data.status, 'payment status');
    return {
      id,
      reference,
      status: status === 'SUCCESS' ? 'successful' :
        status === 'FAIL' || status === 'CLOSE' ? 'failed' : 'pending',
      currency,
      amountMinor,
      feeMinor: data.fee === undefined ? 0 : integer(data.fee, 'fee'),
    };
  }

  async refund(_transactionId: string, _amountMinor: number, _reason: string): Promise<ProviderRefund> {
    throw new Error('OPay sandbox refund dispatch is not enabled until original-reference and refund reconciliation are integrated.');
  }
  async refundStatus(_id: string): Promise<ProviderRefund> {
    throw new Error('OPay sandbox refund status is not enabled until refund reconciliation is integrated.');
  }
  async settlements(_subaccountId: string): Promise<JsonRecord[]> {
    return [];
  }
  async subaccount(_id: string): Promise<JsonRecord> {
    throw new Error('OPay does not expose a verified subaccount lookup in this cashier integration.');
  }
}
