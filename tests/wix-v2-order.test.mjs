import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { open, seal } from '../integration/protocol.mjs';

const domain = new URL('../wix/backend/voucher-domain.mjs', import.meta.url);
const protocol = new URL('../integration/protocol.mjs', import.meta.url);
const source = await readFile(new URL('../wix/backend/voucherPaidOrder.js', import.meta.url), 'utf-8');
const { verifiedPurchase, validTestConfig, voucherCatalogReference, issueVerifiedPurchase } = await import(
  'data:text/javascript,' + encodeURIComponent(source
    .replace("'backend/voucher-domain'", JSON.stringify(domain.href))
    .replace("'backend/voucher-protocol'", JSON.stringify(protocol.href)))
);

const money = amount => ({ amount });
function fixture() {
  const catalog = [300000, 500000, 1000000].map((amountMinor, i) => ({
    productId: 'product-' + i, variantId: 'DEFAULT', currency: 'CZK', kind: 'STORES_DIGITAL_VOUCHER', amountMinor
  }));
  const config = { enabled: true, environment: 'test', key: '5f'.repeat(32), siteId: 'copy-site',
    instanceId: 'I' + '1'.repeat(32), execUrl: 'https://script.google.com/macros/s/test/exec',
    notBefore: '2026-11-26T00:00:00Z', catalog };
  const order = { _id: 'order', checkoutId: 'checkout', _createdDate: '2026-11-27T12:00:00Z',
    status: 'APPROVED', paymentStatus: 'PAID', currency: 'CZK', channelInfo: { type: 'WEB' },
    priceSummary: { total: money('6000.00'), subtotal: money('6000'), totalWithGiftCard: money('6000'),
      discount: money('0.00'), shipping: money('0') },
    lineItems: [{ _id: 'line', quantity: 2, catalogReference: voucherCatalogReference(catalog[0]),
      price: money('3000'), lineItemPrice: money('6000') }] };
  const payment = { status: 'APPROVED', regularPaymentDetails: { offlinePayment: true }, amount: money('6000') };
  const transactions = { orderTransactions: { orderId: 'order', payments: [payment] } };
  return { config, order, transactions, payment };
}

test('Wix normalization uses the Stores catalog and verifies the actual manual-payment record', () => {
  const { config, order, transactions, payment } = fixture();
  assert.equal(validTestConfig(config), true);
  assert.equal(validTestConfig({ ...config, enabled: false }), false);
  assert.equal(order.lineItems[0].catalogReference.appId, '215238eb-22a5-4c36-9e7b-e7c08025e04e');
  assert.equal(order.lineItems[0].catalogReference.options, undefined);
  assert.deepEqual(voucherCatalogReference({ productId: 'product', variantId: 'single-v3' }).options, { variantId: 'single-v3' });
  const purchase = verifiedPurchase('order', order, transactions, config);
  assert.equal(purchase.totalMinor, 600000);
  assert.equal(purchase.items[0].variantId, 'DEFAULT');
  for (const patch of [{ paymentStatus: 'NOT_PAID' }, { status: 'CANCELED' }, { currency: 'EUR' },
    { _createdDate: config.notBefore.slice(0, 8) + '01T00:00:00Z' },
    { priceSummary: { ...order.priceSummary, discount: money('1') } },
    { lineItems: [{ ...order.lineItems[0], price: money('2999') }] }]) {
    assert.equal(verifiedPurchase('order', { ...order, ...patch }, transactions, config), null);
  }
  assert.equal(verifiedPurchase('order', order, { orderTransactions: { ...transactions.orderTransactions, refunds: [{}] } }, config), null);
  payment.regularPaymentDetails.offlinePayment = false;
  assert.equal(verifiedPurchase('order', order, transactions, config), null);
});

test('outbound transport accepts only a signed receipt of the same request and every unit', async () => {
  const { config, order, transactions } = fixture();
  const purchase = verifiedPurchase('order', order, transactions, config);
  const key = Buffer.from(config.key);
  const makeTransport = change => async (url, options) => {
    assert.equal(url, config.execUrl);
    const envelope = JSON.parse(options.body);
    assert.equal(envelope.channel, 'wix-test-v1');
    assert.deepEqual(open(envelope, { key }), purchase);
    const receipt = { ...purchase, kind: 'WIX_ISSUED', records: [1, 2].map(unit => ({
      lineItemId: 'line', unit, action: 'create', operationState: 'CONFIRMED',
      amountCents: 300000, code: 'TEST-AAAA-AAAA-AAA' + unit, expiryMs: Date.now() + 1000
    })) };
    receipt.records[0].code = 'TEST-AAAA-AAAA-AAAA';
    change?.(receipt, envelope);
    return { ok: true, json: async () => seal(receipt, { key, nonce: () => envelope.nonce }) };
  };
  assert.equal(await issueVerifiedPurchase(purchase, config, makeTransport()), 2);
  await assert.rejects(issueVerifiedPurchase(purchase, config, makeTransport(receipt => { receipt.records[1].unit = 1; })), /VOUCHER_RECEIPT/);
  await assert.rejects(issueVerifiedPurchase(purchase, config, makeTransport((_, envelope) => { envelope.nonce = 'different-id'; })), /VOUCHER_RECEIPT/);
});
