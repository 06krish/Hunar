import { Router } from 'express';
import cartRouter from './cart.js';
import ordersRouter, { paymentRouter } from './orders.js';

export function createApiRouter() {
  const router = Router();
  router.use('/cart', cartRouter);
  router.use('/orders', ordersRouter);
  router.use('/payments', paymentRouter);
  return router;
}
