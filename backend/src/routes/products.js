import { Router } from 'express';
import multer from 'multer';
import {
  createProduct,
  generateAiDraft,
  getMyProducts,
  getProductById,
  listProducts,
  publishProduct,
  updateProduct,
  uploadProductImage,
  validateImageUploadTarget,
} from '../controllers/productsController.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '../services/mediaService.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype?.toLowerCase())) {
      const error = new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname);
      error.message = 'Unsupported image MIME type. Allowed: JPEG, PNG, WebP';
      return cb(error);
    }
    return cb(null, true);
  },
});

const uploadMiddleware = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);

function handleImageUpload(req, res, next) {
  uploadMiddleware(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: `Image exceeds maximum allowed size of ${Math.round(MAX_IMAGE_SIZE_BYTES / (1024 * 1024))}MB`,
        });
      }
      return res.status(400).json({ error: err.message || 'Invalid image upload' });
    }
    return res.status(400).json({ error: err.message || 'Invalid image upload' });
  });
}

// Public discovery
router.get('/', listProducts);

// Authenticated artisan listing (must come before GET /:id)
router.get('/mine', requireAuth, requireRole('artisan'), getMyProducts);

// Public / owner-or-admin product detail
router.get('/:id', optionalAuth, getProductById);

// Protected artisan & coordinator endpoints
router.post('/', requireAuth, requireRole('artisan', 'coordinator'), createProduct);
router.post(
  '/:id/images',
  requireAuth,
  requireRole('artisan', 'coordinator'),
  validateImageUploadTarget,
  handleImageUpload,
  uploadProductImage,
);
router.post('/:id/ai-draft', requireAuth, requireRole('artisan', 'coordinator'), generateAiDraft);
router.patch('/:id', requireAuth, requireRole('artisan', 'coordinator'), updateProduct);
router.patch('/:id/publish', requireAuth, requireRole('artisan', 'admin'), publishProduct);

export default router;
