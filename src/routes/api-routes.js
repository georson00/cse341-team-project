import { Router } from 'express';
import { getAllTrains, getTrainById } from '../controllers/trains.js';
import { getAllTrips, getTripById } from '../controllers/trips.js';
import { getSchedulesForTrip, getSchedulesForTripAndMonth } from '../controllers/schedules.js';
import { getAllStations, getStationById, getStationTrips } from '../controllers/stations.js';
import {
    getAllBookingsHandler,
    updateBookingHandler,
    deleteBookingHandler
} from '../controllers/bookings.js';
import { getCurrentUser } from '../controllers/auth.js';
import { requireApiLogin } from '../middleware/auth.js';
import { deleteUserById, getUsers, updateUserById } from '../controllers/users.js';

/**
 * Routes that expose JSON API endpoints.
 *
 * Each route must include an @openapi comment so it shows up in the
 * Swagger docs at /api-docs. Add your routes inside your feature set's
 * section below to avoid merge conflicts with teammates.
 */
import { tripAdminApiRouter } from './trip-admin.js';

const router = Router();

router.use(tripAdminApiRouter);

/* =========================================================================
 * Trains (example)
 * ========================================================================= */

/**
 * @openapi
 * /api/trains:
 *   get:
 *     summary: Get paginated trains
 *     tags: [Trains]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *           minimum: 1
 *         description: Page number (1-based).
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: Number of trains per page (max 50).
 *     responses:
 *       200:
 *         description: Paginated list of trains and pagination metadata.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 trains:
 *                   type: array
 *                   items:
 *                     type: object
 *                 query:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalItems:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *                     hasNextPage:
 *                       type: boolean
 *                     hasPreviousPage:
 *                       type: boolean
 *       400:
 *         description: Invalid pagination query parameter.
 *       500:
 *         description: Server error while fetching trains.
 */
router.get('/api/trains', getAllTrains);

/**
 * @openapi
 * /api/trains/{id}:
 *   get:
 *     summary: Get one train by ID
 *     tags: [Trains]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: series-e353
 *     responses:
 *       200:
 *         description: The requested train.
 *       404:
 *         description: Train not found.
 *       500:
 *         description: Server error while fetching the train.
 */
router.get('/api/trains/:id', getTrainById);

/* =========================================================================
 * W04 Feature Set 1: Core Authentication
 * Protected API routes use requireApiLogin() or requireApiRole(role) from
 * src/middleware/auth.js and document the 401/403 responses below.
 * ========================================================================= */

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     summary: Get the signed-in user
 *     description: >
 *       Returns the user stored in the session. Sign in at /login first; the
 *       browser then sends the kizuna.sid session cookie automatically.
 *     tags: [Authentication]
 *     security:
 *       - SessionCookie: []
 *     responses:
 *       200:
 *         description: The signed-in user.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/SessionUser'
 *       401:
 *         description: Not signed in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *             example: { message: Authentication required }
 */
router.get('/api/auth/me', requireApiLogin, getCurrentUser);

/* =========================================================================
 * W04 Feature Set 3: Protected User Admin Page
 * /api/users, /api/users/{id}
 * ========================================================================= */

/**
 * @openapi
 * /api/users:
 *   get:
 *     summary: List users (paginated, with role filter and keyword search)
 *     description: >
 *       Sign in first. Admins get one page of all users (10 per page by
 *       default, sorted by username). Everyone else gets only their own
 *       account. The role filter and keyword search can be combined and the
 *       results are still paginated. The response includes metadata about the
 *       query, including the filters that were applied. Password hashes are
 *       never returned. Asking for a page past the last one returns an empty
 *       users list with the same metadata.
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: query
 *         name: page
 *         description: Page number, starting at 1.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         description: Users per page.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: sort
 *         description: Field to sort by.
 *         schema:
 *           type: string
 *           enum: [username, displayName, email, createdAt]
 *           default: username
 *       - in: query
 *         name: order
 *         description: Sort direction.
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *       - in: query
 *         name: role
 *         description: Only include users with this role.
 *         schema:
 *           type: string
 *           enum: [customer, admin]
 *       - in: query
 *         name: q
 *         description: >
 *           Keyword search. Case-insensitive partial match on display name,
 *           username and email. Blank means no search. Up to 100 characters.
 *         schema:
 *           type: string
 *           maxLength: 100
 *     responses:
 *       200:
 *         description: One page of users plus query metadata.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 users:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/UserAdminItem'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     totalItems:
 *                       type: integer
 *                       example: 25
 *                     totalPages:
 *                       type: integer
 *                       example: 3
 *                     hasNextPage:
 *                       type: boolean
 *                       example: true
 *                     hasPrevPage:
 *                       type: boolean
 *                       example: false
 *                     sort:
 *                       type: string
 *                       example: username
 *                     order:
 *                       type: string
 *                       example: asc
 *                     filters:
 *                       type: object
 *                       description: The filters that were applied (null when not used).
 *                       properties:
 *                         role:
 *                           type: string
 *                           nullable: true
 *                           example: customer
 *                         q:
 *                           type: string
 *                           nullable: true
 *                           example: tanaka
 *       400:
 *         description: A query parameter is invalid.
 *         content:
 *           application/json:
 *             example:
 *               message: "role must be one of: customer, admin."
 *               errors: ["role must be one of: customer, admin."]
 *       401:
 *         description: Not signed in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       500:
 *         description: Server error while listing users.
 */
router.get('/api/users', requireApiLogin, getUsers);

/**
 * @openapi
 * /api/users/{id}:
 *   put:
 *     summary: Update a user
 *     description: >
 *       Sign in first. You can update your own account, and admins can update
 *       any account. Send only the fields you want to change. Only admins can
 *       change a role, and nobody can change their own role.
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The user's id.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               displayName:
 *                 type: string
 *                 maxLength: 60
 *                 example: Jane Smith
 *               username:
 *                 type: string
 *                 description: 3-30 characters - letters, numbers, dots, dashes or underscores.
 *                 example: jsmith
 *               email:
 *                 type: string
 *                 format: email
 *                 example: jane@example.com
 *               role:
 *                 type: string
 *                 enum: [customer, admin]
 *                 description: Admins only.
 *     responses:
 *       200:
 *         description: The updated user.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/UserAdminItem'
 *       400:
 *         description: Invalid id, invalid fields, nothing to update, or an admin trying to change their own role.
 *         content:
 *           application/json:
 *             example:
 *               message: "email must be a valid email address."
 *       401:
 *         description: Not signed in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: Updating someone else's account without being an admin, or a non-admin trying to change a role.
 *         content:
 *           application/json:
 *             example:
 *               message: Forbidden
 *       404:
 *         description: User not found.
 *       409:
 *         description: That username or email is already in use.
 *         content:
 *           application/json:
 *             example:
 *               message: That username is already in use
 *       500:
 *         description: Server error while updating the user.
 *   delete:
 *     summary: Delete a user
 *     description: >
 *       Sign in first. You can delete your own account (which also signs you
 *       out), and admins can delete any account. The last remaining admin
 *       cannot be deleted.
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The user's id.
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: The user was deleted. There is no response body.
 *       400:
 *         description: Invalid user id.
 *       401:
 *         description: Not signed in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthError'
 *       403:
 *         description: Deleting someone else's account without being an admin.
 *         content:
 *           application/json:
 *             example:
 *               message: Forbidden
 *       404:
 *         description: User not found.
 *       409:
 *         description: This is the last admin, so it cannot be deleted.
 *         content:
 *           application/json:
 *             example:
 *               message: You cannot delete the last admin
 *       500:
 *         description: Server error while deleting the user.
 */
router.put('/api/users/:id', requireApiLogin, updateUserById);
router.delete('/api/users/:id', requireApiLogin, deleteUserById);

/* =========================================================================
 * Feature Set 1: Trips
 * /api/trips, /api/trips/{id}
 * ========================================================================= */

/**
 * @openapi
 * components:
 *   schemas:
 *     Trip:
 *       type: object
 *       properties:
 *         id: { type: string, example: alpine-panorama }
 *         name: { type: string, example: Alpine Panorama Express }
 *         description: { type: string }
 *         region: { type: string, example: central }
 *         startStation: { type: string, example: nagoya }
 *         endStation: { type: string, example: toyama }
 *         duration: { type: string, example: 4.5 hours }
 *         distance: { type: number, example: 180 }
 *         highlights:
 *           type: array
 *           items: { type: string }
 *         bestSeason:
 *           type: string
 *           enum: [spring, summer, autumn, winter]
 *         operatingMonths:
 *           type: array
 *           items: { type: integer, minimum: 1, maximum: 12 }
 *         imageUrl: { type: string, example: /images/routes/alpine-panorama.png }
 *     Error:
 *       type: object
 *       properties:
 *         error: { type: string }
 */

/**
 * @openapi
 * /api/trips:
 *   get:
 *     summary: Get all trips
 *     tags: [Trips]
 *     responses:
 *       200:
 *         description: An object containing the list of trips, sorted by name.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 trips:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *       500:
 *         description: Server error while fetching trips.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/api/trips', getAllTrips);

/**
 * @openapi
 * /api/trips/{id}:
 *   get:
 *     summary: Get one trip by ID
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: alpine-panorama
 *     responses:
 *       200:
 *         description: The requested trip.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: Trip not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Server error while fetching the trip.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/api/trips/:id', getTripById);

/* =========================================================================
 * Feature Set 2: Schedules
 * ========================================================================= */

/**
 * @openapi
 * /api/trips/{id}/schedules:
 *   get:
 *     summary: Get schedules for a trip, optionally filtered by month
 *     description: >
 *       Schedules only store days of the week, so the month filter uses the
 *       trip's operating months. If the trip does not run in the requested
 *       month, an empty list is returned.
 *     tags: [Schedules]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip's id, like alpine-panorama.
 *         schema:
 *           type: string
 *       - in: query
 *         name: month
 *         required: false
 *         description: Month number, 1 (January) to 12 (December).
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 12
 *     responses:
 *       200:
 *         description: Schedules for the trip (an empty list if it does not run that month).
 *       400:
 *         description: The month is not a whole number from 1 to 12.
 *         content:
 *           application/json:
 *             example:
 *               message: month must be a whole number from 1 to 12.
 *       404:
 *         description: Trip not found.
 *         content:
 *           application/json:
 *             example:
 *               message: Trip not found
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             example:
 *               message: Internal server error
 */
router.get('/api/trips/:id/schedules', (req, res, next) => {
  if (req.query.month !== undefined) {
    return getSchedulesForTripAndMonth(req, res, next);
  }
  return getSchedulesForTrip(req, res, next);
});

/* =========================================================================
 * Feature Set 3: Bookings
 * /api/bookings
 * ========================================================================= */

/**
 * @openapi
 * /api/bookings:
 *   get:
 *     summary: Retrieve authorized bookings
 *     description: >
 *       Administrators can retrieve all bookings.
 *       Customers can only retrieve bookings containing
 *       their authenticated email in the passenger list.
 *       Sign in at /login before accessing this endpoint.
 *     tags: [Bookings]
 *     security:
 *       - SessionCookie: []
 *     responses:
 *       200:
 *         description: Bookings retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 bookings:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Authentication required.
 *       500:
 *         description: Server error while retrieving bookings.
 */
router.get('/api/bookings', requireApiLogin, getAllBookingsHandler);

/**
 * @openapi
 * /api/bookings/{id}:
 *   patch:
 *     summary: Update a booking
 *     description: >
 *       Administrators can update any booking.
 *       Customers can only update bookings associated
 *       with their authenticated email.
 *       Only ticket class, selected day, and passenger
 *       information can be modified.
 *     tags: [Bookings]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Booking confirmation ID.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             additionalProperties: false
 *             properties:
 *               ticketClass:
 *                 type: string
 *                 enum: [standard, premium, first]
 *               selectedDay:
 *                 type: string
 *                 enum:
 *                   - monday
 *                   - tuesday
 *                   - wednesday
 *                   - thursday
 *                   - friday
 *                   - saturday
 *                   - sunday
 *               passengers:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 8
 *                 items:
 *                   type: object
 *                   required:
 *                     - firstName
 *                     - lastName
 *                     - email
 *                     - phone
 *                   properties:
 *                     firstName:
 *                       type: string
 *                     lastName:
 *                       type: string
 *                     email:
 *                       type: string
 *                     phone:
 *                       type: string
 *           example:
 *             ticketClass: premium
 *             selectedDay: monday
 *     responses:
 *       200:
 *         description: Booking updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 booking:
 *                   type: object
 *       400:
 *         description: Invalid update fields or booking data.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: User is not authorized.
 *       404:
 *         description: Booking not found or inaccessible.
 *       500:
 *         description: Server error while updating the booking.
 */
router.patch(
    '/api/bookings/:id',
    requireApiLogin,
    updateBookingHandler
);

/**
 * @openapi
 * /api/bookings/{id}:
 *   delete:
 *     summary: Delete a booking
 *     description: >
 *       Administrators can delete any booking.
 *       Customers can only delete bookings containing
 *       their authenticated email in the passenger list.
 *     tags: [Bookings]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Booking confirmation ID.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking deleted successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *             example:
 *               message: Booking deleted successfully
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: User is not authorized.
 *       404:
 *         description: Booking not found or inaccessible.
 *       500:
 *         description: Server error while deleting the booking.
 */
router.delete(
    '/api/bookings/:id',
    requireApiLogin,
    deleteBookingHandler
);
/* =========================================================================
 * Feature Set 4: Ticket Classes
 * /api/ticket-classes, /api/ticket-classes?day={day}
 * ========================================================================= */

/* =========================================================================
 * Feature Set 5: Stations
 * /api/stations, /api/stations/{id}
 * ========================================================================= */

/**
 * @openapi
 * /api/stations:
 *   get:
 *     summary: Get paginated stations
 *     tags: [Stations]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *     responses:
 *       200:
 *         description: Paginated list of stations.
 *       400:
 *         description: Invalid pagination parameters.
 *       500:
 *         description: Server error.
 */
router.get('/api/stations', getAllStations);

/**
 * @openapi
 * /api/stations/{id}:
 *   get:
 *     summary: Get one station by ID
 *     tags: [Stations]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: nagoya
 *     responses:
 *       200:
 *         description: Requested station.
 *       404:
 *         description: Station not found.
 *       500:
 *         description: Server error.
 */
router.get('/api/stations/:id', getStationById);

/**
 * @openapi
 * /api/stations/{id}/trips:
 *   get:
 *     summary: Get trips associated with a station
 *     description: Returns trips that depart from or arrive at the specified station.
 *     tags: [Stations]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         example: nagoya
 *     responses:
 *       200:
 *         description: Station and associated trips.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 station:
 *                   type: object
 *                 trips:
 *                   type: array
 *                   items:
 *                     type: object
 *       404:
 *         description: Station not found.
 *       500:
 *         description: Server error.
 */
router.get('/api/stations/:id/trips', getStationTrips);


export default router;
