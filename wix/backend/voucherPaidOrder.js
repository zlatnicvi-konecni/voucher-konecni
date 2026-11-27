import { inspectPaidOrder } from 'backend/voucher-domain';
import { seal, open } from 'backend/voucher-protocol';

const STORES = '215238eb-22a5-4c36-9e7b-e7c08025e04e';
const DEFAULT_VARIANT = 'DEFAULT';
const EMPTY_VARIANT = '00000000-0000-0000-0000-000000000000';
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);

export function minor(money) {
  const amount = money?.amount;
  if (typeof amount !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)) return NaN;
  const [whole, fraction = ''] = amount.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function absentOrEmpty(items) {
  return items === undefined || (Array.isArray(items) && items.length === 0);
}

export function verifiedPurchase(orderId, order, transactionResult, config) {
  if (!safeId(orderId) || order?._id !== orderId) throw new Error('WIX_ORDER_ID');
  if (order.paymentStatus !== 'PAID') return null;
  const created = new Date(order._createdDate).getTime();
  if (!Number.isFinite(created) || created < Date.parse(config.notBefore) ||
      order.status !== 'APPROVED' || order.channelInfo?.type !== 'WEB' || !safeId(order.checkoutId)) return null;

  const summary = order.priceSummary;
  const totalMinor = minor(summary?.total);
  const lines = order.lineItems;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 10 ||
      minor(summary?.subtotal) !== totalMinor || minor(summary?.totalWithGiftCard) !== totalMinor ||
      minor(summary?.discount) !== 0 || minor(summary?.shipping) !== 0 ||
      !absentOrEmpty(order.appliedDiscounts)) return null;
  const items = lines.map(line => ({
    id: line._id,
    productId: line.catalogReference?.catalogItemId,
    variantId: [undefined, null, EMPTY_VARIANT].includes(line.catalogReference?.options?.variantId)
      ? DEFAULT_VARIANT : line.catalogReference.options.variantId,
    quantity: line.quantity,
    unitAmountMinor: minor(line.price)
  }));
  if (lines.some((line, i) => line.catalogReference?.appId !== STORES ||
      !safeId(items[i].id) || !safeId(items[i].productId) || !safeId(items[i].variantId) ||
      minor(line.lineItemPrice) !== items[i].unitAmountMinor * items[i].quantity)) return null;
  const plan = inspectPaidOrder({
    id: orderId, currency: order.currency, paymentStatus: order.paymentStatus,
    totalMinor, items
  }, config.catalog);
  if (!plan.eligible || plan.units.length > 10) return null;

  const transactions = transactionResult?.orderTransactions;
  if (transactions?.orderId !== orderId || !absentOrEmpty(transactions.refunds) ||
      !Array.isArray(transactions.payments) || transactions.payments.length !== 1) return null;
  const [payment] = transactions.payments;
  if (payment?.status !== 'APPROVED' || payment.regularPaymentDetails?.offlinePayment !== true ||
      !absentOrEmpty(payment.regularPaymentDetails.chargebacks) || minor(payment.amount) !== totalMinor) return null;
  return { kind: 'WIX_PAID_ORDER', environment: 'test', instanceId: config.instanceId,
    siteId: config.siteId, orderId, currency: 'CZK', totalMinor, items };
}

export function voucherCatalogReference(product) {
  const reference = { appId: STORES, catalogItemId: product.productId };
  if (product.variantId !== DEFAULT_VARIANT) reference.options = { variantId: product.variantId };
  return reference;
}

export async function issueVerifiedPurchase(purchase, config, request) {
  const key = Buffer.from(config.key, 'utf8');
  const envelope = seal(purchase, { key });
  const response = await request(config.execUrl, { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel: 'wix-test-v1', ...envelope }) });
  if (!response.ok) throw new Error('VOUCHER_TRANSPORT');
  const signed = await response.json();
  if (signed.nonce !== envelope.nonce) throw new Error('VOUCHER_RECEIPT');
  const receipt = open(signed, { key });
  const expected = new Map();
  for (const line of purchase.items) {
    for (let unit = 1; unit <= line.quantity; unit++) {
      expected.set(JSON.stringify([line.id, unit]), line.unitAmountMinor);
    }
  }
  if (receipt.kind !== 'WIX_ISSUED' || receipt.siteId !== purchase.siteId ||
      receipt.instanceId !== purchase.instanceId || receipt.orderId !== purchase.orderId ||
      !Array.isArray(receipt.records) || receipt.records.length !== expected.size) throw new Error('VOUCHER_RECEIPT');
  const codes = new Set();
  for (const record of receipt.records) {
    const unit = JSON.stringify([record.lineItemId, record.unit]);
    if (record.amountCents !== expected.get(unit) || record.action !== 'create' ||
        record.operationState !== 'CONFIRMED' || !Number.isSafeInteger(record.expiryMs) ||
        !/^TEST-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(record.code) ||
        codes.has(record.code)) throw new Error('VOUCHER_RECEIPT');
    expected.delete(unit);
    codes.add(record.code);
  }
  return receipt.records.length;
}

export function validTestConfig(config) {
  const catalog = config?.catalog;
  if (config?.enabled !== true || config.environment !== 'test' || !safeId(config.siteId) ||
      !/^I[a-f0-9]{32}$/.test(config.instanceId ?? '') ||
      !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(config.execUrl ?? '') ||
      !/^[a-f0-9]{64}$/.test(config.key ?? '') ||
      typeof config.notBefore !== 'string' || !Number.isFinite(Date.parse(config.notBefore)) ||
      !Array.isArray(catalog) || catalog.length !== 3) return false;
  return [300000, 500000, 1000000].every(amount => catalog.some(row =>
    row?.amountMinor === amount && row.currency === 'CZK' && row.kind === 'STORES_DIGITAL_VOUCHER' &&
    safeId(row.productId) && safeId(row.variantId))) &&
    new Set(catalog.map(row => row.productId)).size === 3;
}
