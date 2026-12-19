import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

const DB_STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

/** Reports the database state too, so "API up but no database" is visible at a glance. */
router.get('/', (_req, res) => {
  const db = DB_STATES[mongoose.connection.readyState] ?? 'unknown';
  res.status(db === 'connected' ? 200 : 503).json({
    success: db === 'connected',
    data: { service: 'skill-to-emp-api', db, time: new Date().toISOString() }
  });
});

export default router;
