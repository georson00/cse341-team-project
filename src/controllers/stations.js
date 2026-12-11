
import {
  getStationById as findStationById,
  getAllStations as findAllStations,
} from "../models/stations.js";

import Trip from "../models/trip.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function parsePositiveInt(rawValue, fallbackValue) {
  if (rawValue === undefined) return fallbackValue;

  if (typeof rawValue !== "string" || !/^\d+$/.test(rawValue.trim())) {
    return null;
  }

  const parsed = Number(rawValue.trim());

  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

// Get one station by ID
export async function getStationById(req, res) {
  try {
    const { id } = req.params;
    const foundStation = await findStationById(id);

    if (!foundStation) {
      return res.status(404).json({ error: "Station not found" });
    }

    return res.status(200).json(foundStation);
  } catch (error) {
    console.error("Error fetching station:", error);
    return res.status(500).json({ error: "Failed to fetch station" });
  }
}

// Get all stations with pagination
export async function getAllStations(req, res) {
  try {
    const page = parsePositiveInt(req.query.page, DEFAULT_PAGE);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT);

    if (page === null || limit === null || limit > MAX_LIMIT) {
      return res.status(400).json({
        error: "Invalid pagination parameter",
      });
    }

    const { stations, totalItems } = await findAllStations({
      filter: {},
      page,
      limit,
      sort: { name: 1, _id: 1 },
    });

    const totalPages =
      totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return res.status(200).json({
      stations,
      query: { page, limit },
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    console.error("Error fetching stations:", error);
    return res.status(500).json({ error: "Failed to fetch stations" });
  }
}

// Get trips connected to a station
export async function getStationTrips(req, res) {
  try {
    const { id } = req.params;
    const foundStation = await findStationById(id);

    if (!foundStation) {
      return res.status(404).json({ error: "Station not found" });
    }

    const trips = await Trip.find({
      $or: [{ startStation: id }, { endStation: id }],
    }).lean();

    return res.status(200).json({
      station: foundStation,
      trips,
    });
  } catch (error) {
    console.error("Error fetching station trips:", error);
    return res.status(500).json({ error: "Failed to fetch station trips" });
  }
}

// Get a trip with its origin and destination stations
export async function getTripStations(req, res) {
  try {
    const trip = await Trip.findOne({ id: req.params.id }).lean();

    if (!trip) {
      return res.status(404).json({ error: "Trip not found" });
    }

    const [startStation, endStation] = await Promise.all([
      findStationById(trip.startStation),
      findStationById(trip.endStation),
    ]);

    if (!startStation || !endStation) {
      return res.status(404).json({ error: "Trip station not found" });
    }

    return res.status(200).json({
      trip,
      startStation,
      endStation,
    });
  } catch (error) {
    console.error("Error fetching trip stations:", error);
    return res.status(500).json({ error: "Failed to fetch trip stations" });
  }
}
