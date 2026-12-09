import mongoose from 'mongoose';

export const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
];

// 24-hour time like "08:30" (00:00 to 23:59)
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_MESSAGE = '{PATH} must be a 24-hour time like "08:30".';

const scheduleSchema = new mongoose.Schema(
  {
    id: {
      type: Number,
      required: true,
      unique: true
    },
    tripId: {
      type: String,
      required: true
    },
    departureTime: {
      type: String,
      required: true,
      match: [TIME_PATTERN, TIME_MESSAGE]
    },
    arrivalTime: {
      type: String,
      required: true,
      match: [TIME_PATTERN, TIME_MESSAGE]
    },
    daysOfWeek: {
      type: [{ type: String, enum: DAYS_OF_WEEK }],
      required: true,
      validate: {
        validator: (days) => days.length > 0,
        message: 'daysOfWeek must have at least one day.'
      }
    },
    status: {
      type: Boolean,
      default: true
    }
  },
  { collection: 'schedules' }
);

export default mongoose.model('Schedule', scheduleSchema);
