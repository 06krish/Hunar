import * as ordersService from '../services/orders.service.js';

export async function createOrder(req, res, next) {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body?.idempotency_key;
    const order = await ordersService.checkout(req.user.id, idempotencyKey);
    res.status(200).json(order);
  } catch (error) {
    next(error);
  }
}

export async function listBuyerOrders(req, res, next) {
  try {
    const orders = await ordersService.listBuyerOrders(
      req.user.id,
      req.query.limit,
      req.query.offset
    );
    res.json({ orders, limit: req.query.limit, offset: req.query.offset });
  } catch (error) {
    next(error);
  }
}

export async function listArtisanOrders(req, res, next) {
  try {
    const items = await ordersService.listArtisanOrders(
      req.user.id,
      req.query.limit,
      req.query.offset
    );
    res.json({ items });
  } catch (error) {
    next(error);
  }
}

export async function getOrderDetail(req, res, next) {
  try {
    const order = await ordersService.getOrderDetail(req.user, req.params.id);
    res.json(order);
  } catch (error) {
    next(error);
  }
}

export async function verifyPayment(req, res, next) {
  try {
    const result = await ordersService.verifyPayment(req.user.id, {
      orderId: req.body?.order_id,
      gateway: req.body?.gateway,
      gatewayPaymentId: req.body?.gateway_payment_id,
      outcome: req.body?.outcome
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}
