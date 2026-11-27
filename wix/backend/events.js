import { processVoucherPayment } from 'backend/voucherTest';

export async function wixEcom_onOrderPaymentStatusUpdated(event) {
  try {
    const result = await processVoucherPayment(event?.metadata?.entityId);
    if (result.status === 'MANUAL_REVIEW') console.warn('WIX_TEST_VOUCHER_REVIEW');
  } catch (_) {
    // Use the admin replay with the test order ID after diagnosis. Never log payloads.
    console.error('WIX_TEST_VOUCHER_REPLAY_REQUIRED');
  }
}
