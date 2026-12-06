import express from 'express';
import authRoutes from './auth.js';
import consentRoutes from './consents.js';
import cartRoutes from './cart.js';
import orderRoutes from './orders.js';
import productRoutes from './products.js';
import verificationRoutes from './verification.js';

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/consents', consentRoutes);
router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/', orderRoutes);
router.use('/verification', verificationRoutes);

// Teammates mount their modules below:
// router.use('/', catalogRoutes);       // Module 2
// router.use('/artisans', artisanRoutes); // Module 2

export default router;