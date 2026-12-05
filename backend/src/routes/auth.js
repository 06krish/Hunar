import express from 'express';
import {
  currentUserHandler,
  logoutHandler,
  requestOtpHandler,
  verifyOtpHandler,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/otp/request', requestOtpHandler);
router.post('/otp/verify', verifyOtpHandler);
router.get('/me', requireAuth, currentUserHandler);
router.post('/logout', logoutHandler);

export default router;
