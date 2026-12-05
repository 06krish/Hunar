import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as controller from '../controllers/orders.controller.js';

const router = Router();
export const paymentRouter = Router();

router.post('/', requireAuth, controller.createOrder);
router.get('/', requireAuth, controller.listBuyerOrders);
router.get('/artisan', requireAuth, requireRole('artisan', 'admin'), controller.listArtisanOrders);
router.get('/:id', requireAuth, controller.getOrderDetail);
paymentRouter.post('/verify', requireAuth, controller.verifyPayment);

export default router;
