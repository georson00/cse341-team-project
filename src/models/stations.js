import station from "./schemas/stations.js";

export async function getStationById(id) {
  return station.findOne({ id }).lean();
}

export async function getAllStations({
  filter = {},
  page = 1,
  limit = 10,
  sort = { name: 1, _id: 1 },
} = {}) {
  const skip = (page - 1) * limit;

  const [stations, totalItems] = await Promise.all([
    station.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    station.countDocuments(filter),
  ]);

  return { stations, totalItems };
}
