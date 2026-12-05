import express from 'express';
import { createApiRouter } from './routes/index.js';
import { AppError } from './utils/appError.js';

export function createApp({ authenticate } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  if (typeof authenticate === 'function') {
    app.use(authenticate);
  }
  app.use('/api/v1', createApiRouter());

  app.use((req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` }
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        error: {
          code: error.code,
          message: error.message,
          details: error.details
        }
      });
    }
    console.error(error);
    return res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' }
    });
  });

  return app;
}

if (process.argv[1] && process.argv[1].endsWith('/src/app.js')) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Hunar commerce module listening on port ${port}`);
  });
}
