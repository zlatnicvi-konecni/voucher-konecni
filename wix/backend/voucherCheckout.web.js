import { webMethod, Permissions } from 'wix-web-module';
import { checkout } from 'wix-ecom-backend';
import { elevate } from 'wix-auth';
import { checkoutIntent } from 'backend/voucher-domain';
import { voucherCatalogReference } from 'backend/voucherPaidOrder';
import { loadVoucherTest, processVoucherPayment } from 'backend/voucherTest';

const createCheckout = elevate(checkout.createCheckout);
const unavailable = { available: false,
  message: 'Testovací návrh není připojen k pokladně. Objednávka nebyla vytvořena.' };

export const prepareVoucherCheckout = webMethod(Permissions.Anyone, async selection => {
  const config = await loadVoucherTest();
  if (!config || Date.parse(config.notBefore) > Date.now()) return unavailable;
  const catalog = Object.fromEntries(config.catalog.map(row => [row.amountMinor / 100, row]));
  const intent = checkoutIntent(selection, catalog);
  const result = await createCheckout({ channelType: 'WEB', lineItems: [{
    catalogReference: voucherCatalogReference(intent), quantity: intent.quantity
  }] });
  if (!result?._id) return unavailable;
  return { available: true, checkoutId: result._id };
});

export const replayTestVoucherOrder = webMethod(Permissions.Admin, async orderId => {
  try { return await processVoucherPayment(orderId); }
  catch (_) { return { status: 'RETRY_FAILED' }; }
});
