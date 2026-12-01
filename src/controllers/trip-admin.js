import mongoose from 'mongoose';
import Trip from '../models/trip.js';

function slugify(text) {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `trip-${Date.now()}`;
}

async function uniqueTripId(name) {
  const base = slugify(name);
  let candidate = base;
  let n = 2;
  while (await Trip.exists({ id: candidate })) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

function toHighlights(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

export function renderTripAdminPage(req, res) {
  return res.status(200).render('trips/admin', {
    title: 'Trip Admin - Kizuna Rail',
  });
}

export async function listTripsAdmin(req, res) {
  try {
    const page = Number.parseInt(req.query.page ?? '1', 10);
    const limit = Number.parseInt(req.query.limit ?? '10', 10);
    const region = typeof req.query.region === 'string' ? req.query.region.trim() : '';
    const season = typeof req.query.season === 'string' ? req.query.season.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    if (!Number.isInteger(page) || page < 1 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({
        message: 'Page must be at least 1 and limit must be between 1 and 100.',
      });
    }

    if (region.length > 100 || season.length > 100 || search.length > 100) {
      return res.status(400).json({
        message: 'Region, season, and search must not exceed 100 characters.',
      });
    }

    const filter = {};

    if (region) {
      filter.region = region;
    }

    if (season) {
      filter.bestSeason = season;
    }

    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, 'i');
      filter.$or = [
        { name: searchRegex },
        { description: searchRegex },
      ];
    }

    const totalTrips = await Trip.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalTrips / limit));
    const trips = await Trip.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    return res.status(200).json({
      trips,
      currentPage: page,
      itemsPerPage: limit,
      totalTrips,
      totalPages,
    });
  } catch (err) {
    console.error('Error listing trips for admin:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export async function createTripAdmin(req, res) {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ message: 'Trip name is required' });
    }

    const payload = {
      id: await uniqueTripId(name),
      name,
      description: typeof req.body.description === 'string' ? req.body.description.trim() : '',
      startStation: typeof req.body.startStation === 'string' ? req.body.startStation.trim() : '',
      endStation: typeof req.body.endStation === 'string' ? req.body.endStation.trim() : '',
      duration: typeof req.body.duration === 'string' ? req.body.duration.trim() : '',
      highlights: toHighlights(req.body.highlights),
    };

    const created = await Trip.create(payload);
    return res.status(201).json(created);
  } catch (err) {
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    console.error('Error creating trip:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export async function updateTripAdmin(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const updates = {};
    if (typeof req.body.name === 'string') {
      const trimmed = req.body.name.trim();
      if (!trimmed) {
        return res.status(400).json({ message: 'Trip name cannot be empty' });
      }
      updates.name = trimmed;
    }
    if (typeof req.body.description === 'string') {
      updates.description = req.body.description.trim();
    }
    if (typeof req.body.startStation === 'string') {
      updates.startStation = req.body.startStation.trim();
    }
    if (typeof req.body.endStation === 'string') {
      updates.endStation = req.body.endStation.trim();
    }
    if (typeof req.body.duration === 'string') {
      updates.duration = req.body.duration.trim();
    }
    if (req.body.highlights !== undefined) {
      updates.highlights = toHighlights(req.body.highlights);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided for update' });
    }

    const updated = await Trip.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();

    if (!updated) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    return res.status(200).json(updated);
  } catch (err) {
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    console.error('Error updating trip:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export async function deleteTripAdmin(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const deleted = await Trip.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    return res.status(200).json({ message: 'Trip deleted', id });
  } catch (err) {
    console.error('Error deleting trip:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}
