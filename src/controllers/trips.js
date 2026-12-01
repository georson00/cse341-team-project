import mongoose from 'mongoose';
import { getAllTrips as findAllTrips, getTripById as findTripById } from '../models/trips.js';
import TripModel from '../models/trip.js';

function slugifyTrip(text) {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `trip-${Date.now()}`;
}

async function uniqueTripSlug(name) {
  const base = slugifyTrip(name);
  let candidate = base;
  let n = 2;
  while (await TripModel.exists({ id: candidate })) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

function normalizeHighlights(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

export async function getAllTrips(req, res) {
  try {
    const trips = await findAllTrips();
    return res.status(200).json(trips);
  } catch (err) {
    console.error('Internal server error (getAllTrips):', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getTripById(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid trip id' });
    }

    const trip = await findTripById(id);

    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }

    return res.status(200).json(trip);
  } catch (err) {
    console.error('Internal server error (getTripById):', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export async function createTrip(req, res) {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ message: 'Trip name is required' });
    }

    const payload = {
      id: await uniqueTripSlug(name),
      name,
      description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
      region: typeof req.body?.region === 'string' ? req.body.region.trim() : '',
      startStation: typeof req.body?.startStation === 'string' ? req.body.startStation.trim() : '',
      endStation: typeof req.body?.endStation === 'string' ? req.body.endStation.trim() : '',
      duration: typeof req.body?.duration === 'string' ? req.body.duration.trim() : '',
      highlights: normalizeHighlights(req.body?.highlights),
    };

    const created = await TripModel.create(payload);
    return res.status(201).json(created);
  } catch (err) {
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    console.error('Internal server error (createTrip):', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
}

export function renderTripsList(req, res) {
  return res.render('trips/list', {
    title: 'Trips - Kizuna Rail',
  });
}

export async function renderTripDetails(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).render('error', {
        title: 'Invalid Trip',
        message: 'Invalid trip ID.',
      });
    }

    const trip = await findTripById(id);

    if (!trip) {
      return res.status(404).render('error', {
        title: 'Trip Not Found',
        message: 'Trip not found.',
      });
    }

    return res.render('trips/details', {
      title: trip.title || 'Trip Details',
      trip,
    });
  } catch (err) {
    console.error('Internal server error (renderTripDetails):', err);
    return res.status(500).render('error', {
      title: 'Server Error',
      message: 'Internal server error',
    });
  }
}
