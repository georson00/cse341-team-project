
import Booking from './schemas/bookings.js';

const getAllBookings = async () => {
  return await Booking.find({}).sort({ createdAt: -1 }).lean();
};

const getBookingsByPassengerEmail = async (email) => {
    return await Booking.find({
        'passengers.email': email.trim().toLowerCase()
    })
        .sort({ createdAt: -1 })
        .lean();
};

const getPaginatedBookings = async ({
    page = 1,
    pageSize = 10,
    passengerEmail = null,
    ticketClass = null,
    startDate = null,
    endDate = null
} = {}) => {
    const filter = {};

    // Restrict bookings to the authenticated customer.
    if (passengerEmail !== null) {
        filter['passengers.email'] =
            passengerEmail.trim().toLowerCase();
    }

    // Filter by ticket class.
    if (ticketClass !== null) {
        filter.ticketClass = ticketClass;
    }

    // Filter by booking date range.
    if (startDate !== null || endDate !== null) {
        filter.createdAt = {};

        if (startDate !== null) {
            filter.createdAt.$gte = startDate;
        }

        if (endDate !== null) {
            filter.createdAt.$lt = endDate;
        }
    }

    const skip = (page - 1) * pageSize;

    const [bookings, totalBookings] = await Promise.all([
        Booking.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(pageSize)
            .lean(),

        Booking.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalBookings / pageSize);

    return {
        bookings,
        pagination: {
            page,
            limit: pageSize,
            totalItems: totalBookings,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1 && totalPages > 0
        }
    };
};
const getBookingById = async (id) => {
    return await Booking.findOne({ id }).lean();
};

const createBooking = async (bookingData) => {
    const booking = new Booking(bookingData);
    return await booking.save();
};

const updateBooking = async (id, updates, passengerEmail) => {
    const filter = { id };

    if (passengerEmail !== null) {
        filter['passengers.email'] =
            passengerEmail.trim().toLowerCase();
    }

    return await Booking.findOneAndUpdate(
        filter,
        { $set: updates },
        {
            returnDocument: 'after',
            runValidators: true
        }
    ).lean();
};

const deleteBooking = async (id, passengerEmail) => {
    const filter = { id };

    if (passengerEmail !== null) {
        filter['passengers.email'] =
            passengerEmail.trim().toLowerCase();
    }

    return await Booking.findOneAndDelete(filter).lean();
};

export {
    getAllBookings,
    getBookingsByPassengerEmail,
    getPaginatedBookings,
    getBookingById,
    createBooking,
    updateBooking,
    deleteBooking
};
