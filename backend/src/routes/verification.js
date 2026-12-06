import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as verificationController from '../controllers/verification.controller.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

router.post('/cases', requireAuth, requireRole('artisan', 'coordinator'), verificationController.createCase);
router.post(
  '/cases/:id/evidence',
  requireAuth,
  requireRole('artisan', 'coordinator'),
  upload.single('file'),
  verificationController.uploadEvidence,
);
router.get('/cases/mine', requireAuth, requireRole('artisan', 'coordinator'), verificationController.listMine);
router.get('/queue', requireAuth, requireRole('verifier', 'admin'), verificationController.listQueue);
router.get(
  '/cases/:id',
  requireAuth,
  requireRole('verifier', 'admin', 'artisan', 'coordinator'),
  verificationController.getCase,
);
router.post(
  '/cases/:id/decision',
  requireAuth,
  requireRole('verifier', 'admin'),
  verificationController.submitDecision,
);

export default router;
