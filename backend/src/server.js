import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import 'dotenv/config';
import { prisma } from './db/prisma.js';
import catalogRoutes from './routes/catalog.js';
import artisanRoutes from './routes/artisans.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use('/api/v1', catalogRoutes);
app.use('/api/v1', artisanRoutes);

app.get('/api/v1/health', async (_req, res) => {
  try {
    const result = await prisma.$queryRaw`SELECT NOW() AS db_time`;
    res.json({ status: 'ok', dbTime: result[0].db_time });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.use((err, _req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({ error: 'A record with the same unique value already exists' });
  }

  if (err?.code === 'P2003') {
    return res.status(400).json({ error: 'A referenced record does not exist' });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({ error: 'Record not found' });
  }

  if (err?.status === 400) {
    return res.status(400).json({ error: 'Invalid request body' });
  }

  console.error('Unhandled API error', err);
  return res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Hunar API running on http://localhost:${PORT}`);
});