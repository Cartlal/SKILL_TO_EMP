import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import healthRouter from './routes/health.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/health', healthRouter);

const port = Number(process.env.PORT ?? 5000);

async function start(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri);
      console.log('MongoDB connected');
    } catch (err) {
      console.warn('MongoDB not reachable, continuing without it:', (err as Error).message);
    }
  }
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
}

void start();
