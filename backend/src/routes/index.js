import express from 'express';
import authRoutes from './auth.js';
import consentRoutes from './consents.js';

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/consents', consentRoutes);

// Teammates mount their modules below:
// router.use('/', catalogRoutes);       // Module 2
// router.use('/artisans', artisanRoutes); // Module 2
// router.use('/products', productRoutes); // Module 3
// router.use('/cart', cartRoutes);        // Module 4
// router.use('/orders', orderRoutes);     // Module 4

export default router;