import { orders, orderTransactions } from 'wix-ecom-backend';
import { elevate } from 'wix-auth';
import { fetch } from 'wix-fetch';
import { secrets } from 'wix-secrets-backend.v2';
import { issueVerifiedPurchase, validTestConfig, verifiedPurchase } from 'backend/voucherPaidOrder';

const getSecret = elevate(secrets.getSecretValue);
const getOrder = elevate(orders.getOrder);
const listTransactions = elevate(orderTransactions.listTransactionsForSingleOrder);

export async function loadVoucherTest() {
  try {
    // Secrets are site-local. Order and transaction APIs also run in this site's context.
    const { value } = await getSecret('VOUCHER_V2_TEST');
    const config = JSON.parse(value);
    if (validTestConfig(config)) return config;
  } catch (_) {
    // The site remains closed when the isolated configuration is unavailable.
  }
  return null;
}

export async function processVoucherPayment(orderId) {
  if (typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(orderId)) return { status: 'IGNORED' };
  const config = await loadVoucherTest();
  if (!config) return { status: 'DISABLED' };
  const first = await getOrder(orderId);
  if (first._id !== orderId || first.paymentStatus !== 'PAID') return { status: 'IGNORED' };
  const transactions = await listTransactions(orderId);
  // Read again after transactions in case status changed while Wix was queried.
  const order = await getOrder(orderId);
  const purchase = verifiedPurchase(orderId, order, transactions, config);
  if (!purchase) return { status: 'MANUAL_REVIEW' };
  const count = await issueVerifiedPurchase(purchase, config, fetch);
  return { status: 'CONFIRMED', count };
}
