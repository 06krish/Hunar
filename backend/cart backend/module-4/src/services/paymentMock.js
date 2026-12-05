export function verifyTestPayment({ gateway, gatewayPaymentId, outcome = 'succeeded' }) {
  if (outcome !== 'succeeded' && outcome !== 'failed') {
    throw new Error('outcome must be succeeded or failed');
  }
  if (!gateway || !gatewayPaymentId) {
    throw new Error('gateway and gateway_payment_id are required');
  }

  return {
    gateway,
    gateway_payment_id: gatewayPaymentId,
    status: outcome === 'succeeded' ? 'captured' : 'failed',
    outcome,
    is_test_mode: true
  };
}
