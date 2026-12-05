import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as controller from '../controllers/cart.controller.js';

const router = Router();

router.get('/', requireAuth, controller.getCart);
router.post('/items', requireAuth, controller.addCartItem);
router.patch('/items/:itemId', requireAuth, controller.updateCartItem);
router.delete('/items/:itemId', requireAuth, controller.removeCartItem);
router.delete('/', requireAuth, controller.clearCart);

export default router;
