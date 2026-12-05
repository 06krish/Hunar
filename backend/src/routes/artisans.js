import { Router } from 'express';
import * as artisanController from '../controllers/artisan.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/artisans', artisanController.listArtisans);
router.get('/artisans/featured', artisanController.listFeaturedArtisans);
router.get('/artisans/:slug/products', artisanController.listArtisanProducts);
router.get('/artisans/:slug', artisanController.getArtisan);

router.post('/artisans/profile', requireAuth, requireRole('artisan'), artisanController.createProfile);
router.patch('/artisans/profile/:id', requireAuth, artisanController.updateProfile);

router.post('/groups', requireAuth, requireRole('coordinator', 'admin'), artisanController.createGroup);
router.get('/groups/mine', requireAuth, requireRole('coordinator', 'admin'), artisanController.listMyGroups);
router.post('/groups/:id/artisans', requireAuth, requireRole('coordinator', 'admin'), artisanController.addArtisanToGroup);

export default router;
