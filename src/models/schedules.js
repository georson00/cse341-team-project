import Schedule from './schemas/schedules.js';
import Trip from './trip.js';

/**
 * Gets the schedules for one trip, optionally for one month (1-12).
 *
 * Schedules only store days of the week, so they have no month of their own.
 * The month comes from the trip: a trip lists the months it runs in
 * (operatingMonths). If the trip does not run in the requested month, there
 * are no schedules for that month.
 *
 * @param {string} tripId - the trip's id, like "alpine-panorama"
 * @param {number} [month] - a whole number from 1 to 12 (already validated)
 * @returns {Promise<object[]|null>} the schedules, or null if the trip does not exist
 */
export const getSchedulesByTripId = async (tripId, month = null) => {
  const trip = await Trip.findOne({ id: tripId }).select('operatingMonths').lean();

  if (!trip) {
    return null;
  }

  if (month !== null && !trip.operatingMonths.includes(month)) {
    return [];
  }

  return Schedule.find({ tripId }).sort({ departureTime: 1, id: 1 }).lean();
};
