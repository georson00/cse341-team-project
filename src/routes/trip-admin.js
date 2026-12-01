import { Router } from 'express';
import { requirePageRole, requireApiRole } from '../middleware/auth.js';
import {
  renderTripAdminPage,
  listTripsAdmin,
  createTripAdmin,
  updateTripAdmin,
  deleteTripAdmin,
} from '../controllers/trip-admin.js';

export const tripAdminEjsRouter = Router();
tripAdminEjsRouter.get('/admin/trips', requirePageRole('admin'), renderTripAdminPage);

export const tripAdminApiRouter = Router();
/**
 * @openapi
 * /api/trips:
 *   get:
 *     summary: Get paginated trips for admin
 *     tags:
 *       - Trips Admin
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of trips per page
 *     responses:
 *       200:
 *         description: Paginated trips retrieved successfully
 *       400:
 *         description: Invalid pagination parameters
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       500:
 *         description: Internal server error 
 *      - in: query
        name: region
        schema:
          type: string
        description: Filter trips by region
      - in: query
        name: season
        schema:
          type: string
        description: Filter trips by best season
      - in: query
        name: search
        schema:
          type: string
        description: Search trip names and descriptions
 */
tripAdminApiRouter.get('/api/trips', requireApiRole('admin'), listTripsAdmin);
tripAdminApiRouter.post('/api/trips', requireApiRole('admin'), createTripAdmin);
tripAdminApiRouter.put('/api/trips/:id', requireApiRole('admin'), updateTripAdmin);
tripAdminApiRouter.delete('/api/trips/:id', requireApiRole('admin'), deleteTripAdmin);
   
