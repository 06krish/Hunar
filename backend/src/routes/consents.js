import express from 'express';
import { createConsent, getMyConsents } from '../controllers/consentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/', requireAuth, createConsent);
router.get('/mine', requireAuth, getMyConsents);

export default router;
