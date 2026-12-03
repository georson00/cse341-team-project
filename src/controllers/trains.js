// src/controllers/trains.js
import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
} from "../models/trains.js";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const ALLOWED_SORT_FIELDS = new Set([
  "name",
  "operator",
  "type",
  "powerSource",
  "maxSpeedKmh",
  "capacity",
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

function parseOptionalString(rawValue, fieldName, errors) {
  if (rawValue === undefined) {
    return undefined;
  }
  if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
    errors.push({
      field: fieldName,
      message: `${fieldName} must be a non-empty string when provided.`,
    });
    return null;
  }
  return rawValue.trim();
}

function parseSortParam(rawSort, errors) {
  if (rawSort === undefined) {
    return { sortSpec: { name: 1 }, sortLabel: "name" };
  }
  if (typeof rawSort !== "string" || rawSort.trim().length === 0) {
    errors.push({
      field: "sort",
      message: `sort must be one of: ${Array.from(ALLOWED_SORT_FIELDS).join(", ")} (optional '-' prefix for descending).`,
    });
    return null;
  }

  const trimmed = rawSort.trim();
  const isDescending = trimmed.startsWith("-");
  const field = isDescending ? trimmed.slice(1) : trimmed;

  if (!ALLOWED_SORT_FIELDS.has(field)) {
    errors.push({
      field: "sort",
      message: `Invalid sort field '${field}'. Allowed fields: ${Array.from(ALLOWED_SORT_FIELDS).join(", ")}.`,
    });
    return null;
  }

  const direction = isDescending ? -1 : 1;
  return {
    sortSpec: field === "name" ? { name: direction } : { [field]: direction, name: 1 },
    sortLabel: trimmed,
  };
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
    const errors = [];

    if (page === null) {
      errors.push({
        field: "page",
        message: "page must be a positive integer greater than or equal to 1.",
      });
    }

    if (limit === null || limit > MAX_LIMIT) {
      errors.push({
        field: "limit",
        message: `limit must be an integer between 1 and ${MAX_LIMIT}.`,
      });
    }

    const q = parseOptionalString(req.query.q, "q", errors);
    const type = parseOptionalString(req.query.type, "type", errors);
    const powerSource = parseOptionalString(req.query.powerSource, "powerSource", errors);
    const operator = parseOptionalString(req.query.operator, "operator", errors);
    const parsedSort = parseSortParam(req.query.sort, errors);

    if (errors.length > 0 || q === null || type === null || powerSource === null || operator === null || !parsedSort) {
      return res.status(400).json({
        error: "Invalid query parameter",
        errors,
      });
    }

    const filterConditions = [];

    if (q) {
      const searchRegex = new RegExp(escapeRegex(q), "i");
      filterConditions.push({
        $or: [
          { name: searchRegex },
          { operator: searchRegex },
          { type: searchRegex },
          { powerSource: searchRegex },
          { bestFor: searchRegex },
          { description: searchRegex },
        ],
      });
    }

    if (type) {
      filterConditions.push({
        type: new RegExp(`^${escapeRegex(type)}$`, "i"),
      });
    }

    if (powerSource) {
      filterConditions.push({
        powerSource: new RegExp(`^${escapeRegex(powerSource)}$`, "i"),
      });
    }

    if (operator) {
      filterConditions.push({
        operator: new RegExp(`^${escapeRegex(operator)}$`, "i"),
      });
    }

    const filter = filterConditions.length > 0 ? { $and: filterConditions } : {};

    const { trains, totalItems } = await findAllTrains({
      filter,
      page,
      limit,
      sort: parsedSort.sortSpec,
    });

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    return res.status(200).json({
      trains,
      query: {
        page,
        limit,
        q: q || "",
        type: type || "",
        powerSource: powerSource || "",
        operator: operator || "",
        sort: parsedSort.sortLabel,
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
