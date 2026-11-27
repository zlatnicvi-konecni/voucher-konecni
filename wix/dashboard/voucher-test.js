import { replayTestVoucherOrder } from 'backend/voucherCheckout.web';

const messages = {
  IGNORED: 'Objednávka není zaplacená nebo ID není platné.',
  DISABLED: 'Testovací propojení je vypnuté.',
  MANUAL_REVIEW: 'Objednávka vyžaduje ruční kontrolu.',
  RETRY_FAILED: 'Ověření nebo přenos selhal. Zkontrolujte konfiguraci a logy kopie.'
};

$w.onReady(() => {
  $w('#retryVoucherOrder').onClick(async () => {
    const button = $w('#retryVoucherOrder');
    button.disable();
    try {
      const id = $w('#testOrderId').value.trim();
      const result = await replayTestVoucherOrder(id);
      $w('#testOrderStatus').text = result.status === 'CONFIRMED'
        ? 'Potvrzeno v JOURNALU, počet kusů: ' + result.count
        : messages[result.status] || messages.RETRY_FAILED;
    } catch (_) {
      $w('#testOrderStatus').text = messages.RETRY_FAILED;
    } finally {
      button.enable();
    }
  });
});
