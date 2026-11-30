import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac } from 'node:crypto';
import { OpaySandboxProvider, validOpayCallback } from '../../backend/platform/src/opayProvider.ts';

const credentials = {
  publicKey: 'sandbox-public',
  secretKey: 'sandbox-secret',
  merchantId: '123456789012345',
  callbackUrl: 'https://preview.example.com/api/webhooks/opay',
};
const input = {
  reference: 'seven-test-reference',
  amountMinor: 7500000,
  commissionMinor: 750000,
  currency: 'NGN',
  subaccountId: credentials.merchantId,
  email: 'guest@example.com',
  displayName: 'Test Guest',
  redirectUrl: 'https://preview.example.com/payment/return?reference=seven-test-reference',
  expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
};

test('OPay sandbox creates a Nigerian NGN hosted cashier checkout with integer kobo', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  const provider = new OpaySandboxProvider({
    ...credentials,
    transport: async (url, init) => {
      requestUrl = String(url);
      requestInit = init;
      return new Response(JSON.stringify({
        code: '00000',
        message: 'SUCCESSFUL',
        data: {
          reference: input.reference,
          cashierUrl: 'https://sandboxcashier.opaycheckout.com/apiCashier/redirect/payment/checkout?orderToken=TEST',
        },
      }), { status: 200 });
    },
  });
  const cashier = await provider.checkout(input);
  assert.equal(requestUrl, 'https://sandboxapi.opaycheckout.com/api/v1/international/cashier/create');
  assert.equal(cashier, 'https://sandboxcashier.opaycheckout.com/apiCashier/redirect/payment/checkout?orderToken=TEST');
  const body = JSON.parse(String(requestInit?.body));
  assert.equal(body.country, 'NG');
  assert.deepEqual(body.amount, { total: 7500000, currency: 'NGN' });
  assert.equal(body.productList[0].price, 7500000);
  assert.equal(body.callbackUrl, credentials.callbackUrl);
  assert.equal((requestInit?.headers as Record<string, string>).Authorization, 'Bearer sandbox-public');
});

test('OPay status verification signs the request and normalizes a successful NGN receipt', async () => {
  let requestInit: RequestInit | undefined;
  const provider = new OpaySandboxProvider({
    ...credentials,
    transport: async (_url, init) => {
      requestInit = init;
      return new Response(JSON.stringify({
        code: '00000',
        data: {
          reference: input.reference,
          orderNo: '202611301234567890',
          status: 'SUCCESS',
          amount: { total: 7500000, currency: 'NGN' },
          fee: 10000,
        },
      }), { status: 200 });
    },
  });
  const receipt = await provider.verify(input.reference);
  assert.deepEqual(receipt, {
    id: '202611301234567890',
    reference: input.reference,
    status: 'successful',
    currency: 'NGN',
    amountMinor: 7500000,
    feeMinor: 10000,
  });
  assert.match((requestInit?.headers as Record<string, string>).Authorization, /^Bearer [a-f0-9]{128}$/);
});

test('OPay callback signature validates the documented SHA3-512 canonical payload', () => {
  const payload = {
    amount: '7500000',
    currency: 'NGN',
    reference: input.reference,
    refunded: false,
    status: 'SUCCESS',
    timestamp: '2026-11-30T12:00:00Z',
    token: '202611301234567890',
    transactionId: '202611301234567890',
    country: 'NG',
  };
  const canonical = '{Amount:"7500000",Currency:"NGN",Reference:"seven-test-reference",Refunded:f,Status:"SUCCESS",Timestamp:"2026-11-30T12:00:00Z",Token:"202611301234567890",TransactionID:"202611301234567890"}';
  const signature = createHmac('sha3-512', credentials.secretKey).update(canonical).digest('hex');
  assert.equal(validOpayCallback(payload, signature, credentials.secretKey), true);
  assert.equal(validOpayCallback({ ...payload, amount: '1' }, signature, credentials.secretKey), false);
  assert.equal(validOpayCallback(payload, signature, 'wrong-secret'), false);
});

test('OPay sandbox refuses non-NGN amounts and untrusted cashier destinations', async () => {
  const provider = new OpaySandboxProvider({
    ...credentials,
    transport: async () => new Response(JSON.stringify({
      code: '00000',
      data: { reference: input.reference, cashierUrl: 'https://evil.example/steal' },
    }), { status: 200 }),
  });
  await assert.rejects(provider.checkout({ ...input, currency: 'USD' }), /requires NGN/);
  await assert.rejects(provider.checkout(input), /unexpected cashier destination/);
});

test('OPay sandbox adapter never dispatches a refund without supported original-reference reconciliation', async () => {
  const provider = new OpaySandboxProvider({ ...credentials, transport: fetch });
  await assert.rejects(provider.refund('123456', 1000, 'test'), /refund dispatch is not enabled/);
});
