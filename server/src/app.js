import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import adminRoutes from './routes/admin.js';
import applicationRoutes from './routes/application.js';
import authRoutes from './routes/auth.js';
import bookingRoutes from './routes/bookings.js';
import hotelRoutes from './routes/hotels.js';
import imageRoutes from './routes/images.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet());
  // Only the portal's own frontend may call the API with cookies.
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Slows down password guessing and registration spam (per IP).
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.env === 'test' ? 10000 : 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts from this device. Wait a few minutes and try again.' },
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/hotel-images', imageRoutes);
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/application', authLimiter, applicationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/hotels', hotelRoutes);
  app.use('/api/bookings', bookingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
