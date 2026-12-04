// src/controllers/trains.js
import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
} from "../models/trains.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function parsePositiveInt(rawValue, fallbackValue) {
  if (rawValue === undefined) {
    return fallbackValue;
  }
  if (typeof rawValue !== "string" || !/^\d+$/.test(rawValue.trim())) {
    return null;
  }
  const parsed = Number(rawValue.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return null;
  }
  return parsed;
}

export async function getTrainById(req, res) {
  try {
    const { id } = req.params;

    const foundTrain = await findTrainById(id);

    if (!foundTrain) {
      return res.status(404).json({
        error: "Train not found",
      });
    }

    return res.status(200).json(foundTrain);
  } catch (error) {
    console.error("Error fetching train:", error);

    return res.status(500).json({
      error: "Failed to fetch train",
    });
  }
}

export async function getAllTrains(req, res) {
  try {
    const page = parsePositiveInt(req.query.page, DEFAULT_PAGE);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT);

    if (page === null) {
      return res.status(400).json({
        error: "Invalid pagination parameter",
        errors: [
          {
            field: "page",
            message: "page must be a positive integer greater than or equal to 1.",
          },
        ],
      });
    }

    if (limit === null || limit > MAX_LIMIT) {
      return res.status(400).json({
        error: "Invalid pagination parameter",
        errors: [
          {
            field: "limit",
            message: `limit must be an integer between 1 and ${MAX_LIMIT}.`,
          },
        ],
      });
    }

    const { trains, totalItems } = await findAllTrains({
      filter: {},
      page,
      limit,
      sort: { name: 1 },
    });

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return res.status(200).json({
      trains,
      query: {
        page,
        limit,
      },
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    console.error("Error fetching trains:", error);

    return res.status(500).json({
      error: "Failed to fetch trains",
    });
  }
}

// EJS controller: renders the trains page. The train cards are loaded
// client-side from /api/trains (see hookTrainsCatalog in public/js/main.js).
export function trainsPage(req, res) {
  return res.render("trains", { title: "Trains" });
}
