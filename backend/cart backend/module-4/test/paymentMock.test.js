import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyTestPayment } from '../src/services/paymentMock.js';

test('mock payment is always test mode and succeeds', () => {
  const payment = verifyTestPayment({
    gateway: 'mock_razorpay',
    gatewayPaymentId: 'pay_test_1'
  });
  assert.equal(payment.is_test_mode, true);
  assert.equal(payment.status, 'captured');
});

test('mock payment records failed outcome', () => {
  const payment = verifyTestPayment({
    gateway: 'mock_razorpay',
    gatewayPaymentId: 'pay_test_2',
    outcome: 'failed'
  });
  assert.equal(payment.is_test_mode, true);
  assert.equal(payment.status, 'failed');
  assert.equal(payment.outcome, 'failed');
});

test('mock payment rejects missing fields and invalid outcome', () => {
  assert.throws(() => verifyTestPayment({ gatewayPaymentId: 'pay_1' }), /required/);
  assert.throws(
    () => verifyTestPayment({
      gateway: 'mock',
      gatewayPaymentId: 'pay_1',
      outcome: 'unknown'
    }),
    /outcome/
  );
});
