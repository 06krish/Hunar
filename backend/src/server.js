import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { prisma } from './db/prisma.js';
import apiRoutes from './routes/index.js';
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

app.use('/api/v1', apiRoutes);

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Hunar API running on http://localhost:${PORT}`);
});
