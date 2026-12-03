import { getSchedulesByTripId } from '../models/schedules.js';

const MONTH_ERROR = 'month must be a whole number from 1 to 12.';

// GET /api/trips/:id/schedules
export const getSchedulesForTrip = async (req, res) => {
  try {
    const schedules = await getSchedulesByTripId(req.params.id);

    if (schedules === null) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    return res.status(200).json(schedules);
  } catch (error) {
    // The real error goes to the server log. The client only gets a safe message.
    console.error('Failed to fetch schedules:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/trips/:id/schedules?month=4
export const getSchedulesForTripAndMonth = async (req, res) => {
  const { month } = req.query;

  // Must be plain digits (this also rejects repeated params like ?month=1&month=2).
  if (typeof month !== 'string' || !/^\d{1,2}$/.test(month)) {
    return res.status(400).json({ message: MONTH_ERROR });
  }

  const monthNumber = Number(month);

  if (monthNumber < 1 || monthNumber > 12) {
    return res.status(400).json({ message: MONTH_ERROR });
  }

  try {
    const schedules = await getSchedulesByTripId(req.params.id, monthNumber);

    if (schedules === null) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    return res.status(200).json(schedules);
  } catch (error) {
    console.error('Failed to fetch schedules:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
