const hookRegionSorter = () => {
    const regionSelect = document.getElementById('region-filter');
    if (regionSelect) {
        regionSelect.addEventListener('change', () => {
            const selectedRegion = regionSelect.value;
            const url = new URL(window.location.href);

            if (selectedRegion && selectedRegion !== 'all') {
                url.searchParams.set('region', selectedRegion);
            } else {
                url.searchParams.delete('region');
            }
            
            window.location.href = url.toString();
        });
    }
};

const hookSeasonSorter = () => {
    const seasonSelect = document.getElementById('season-filter');
    if (seasonSelect) {
        seasonSelect.addEventListener('change', () => {
            const selectedSeason = seasonSelect.value;
            const url = new URL(window.location.href);

            if (selectedSeason && selectedSeason !== 'all') {
                url.searchParams.set('season', selectedSeason);
            } else {
                url.searchParams.delete('season');
            }
            
            window.location.href = url.toString();
        });
    }
};

const hookTrainsCatalog = async () => {
    const listEl = document.getElementById('trains-list');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');
    const paginationEl = document.getElementById('trains-pagination');
    const prevBtn = document.getElementById('trains-prev-btn');
    const nextBtn = document.getElementById('trains-next-btn');
    const pageInfoEl = document.getElementById('trains-page-info');

    if (!listEl || !templateEl) {
        return;
    }

    const pageSize = 10;
    const urlParams = new URLSearchParams(window.location.search);
    const initialPage = Math.max(1, Number.parseInt(urlParams.get('page') || '1', 10) || 1);

    const loadPage = async (targetPage) => {
        if (loadingEl) {
            loadingEl.hidden = false;
        }
        if (errorEl) {
            errorEl.hidden = true;
            errorEl.textContent = '';
        }

        try {
            const query = new URLSearchParams({
                page: String(targetPage),
                limit: String(pageSize),
            });
            const response = await fetch(`/api/trains?${query.toString()}`);
            if (!response.ok) {
                throw new Error(`Failed to load trains (${response.status})`);
            }

            const payload = await response.json();
            const trains = payload.trains || [];
            const pagination = payload.pagination || {};
            const currentPage = pagination.page || targetPage;
            const totalPages = pagination.totalPages || 0;
            const fragment = document.createDocumentFragment();

            trains.forEach((trainItem) => {
                const card = templateEl.content.cloneNode(true);
                const imageEl = card.querySelector('[data-field="image"]');

                imageEl.src = trainItem.imageUrl;
                imageEl.alt = trainItem.imageAlt || `${trainItem.name} train`;

                card.querySelector('[data-field="name"]').textContent = trainItem.name;
                card.querySelector('[data-field="operator"]').textContent = trainItem.operator;
                card.querySelector('[data-field="type"]').textContent = trainItem.type;
                card.querySelector('[data-field="speed"]').textContent = `${trainItem.maxSpeedKmh} km/h`;
                card.querySelector('[data-field="seats"]').textContent = `${trainItem.capacity} seats`;
                card.querySelector('[data-field="power"]').textContent = trainItem.powerSource;
                card.querySelector('[data-field="description"]').textContent = trainItem.description;
                card.querySelector('[data-field="best-for"]').textContent = trainItem.bestFor;

                fragment.appendChild(card);
            });

            listEl.replaceChildren(fragment);

            const nextUrl = new URL(window.location.href);
            if (currentPage > 1) {
                nextUrl.searchParams.set('page', String(currentPage));
            } else {
                nextUrl.searchParams.delete('page');
            }
            window.history.replaceState({}, '', nextUrl.toString());

            if (paginationEl) {
                const hasItemsOrPages = totalPages > 0 || trains.length > 0;
                paginationEl.hidden = !hasItemsOrPages;
                if (pageInfoEl) {
                    pageInfoEl.textContent = `Page ${currentPage} of ${Math.max(1, totalPages)}`;
                }
                if (prevBtn) {
                    prevBtn.disabled = !pagination.hasPreviousPage;
                    prevBtn.onclick = () => loadPage(currentPage - 1);
                }
                if (nextBtn) {
                    nextBtn.disabled = !pagination.hasNextPage;
                    nextBtn.onclick = () => loadPage(currentPage + 1);
                }
            }

            if (loadingEl) {
                loadingEl.hidden = true;
            }
        } catch (error) {
            if (loadingEl) {
                loadingEl.hidden = true;
            }
            if (paginationEl) {
                paginationEl.hidden = true;
            }
            if (errorEl) {
                errorEl.hidden = false;
                errorEl.textContent = 'Unable to load trains right now. Please try again in a moment.';
            }
        }
    };

    await loadPage(initialPage);
};

const capitalize = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);

// Adds one <option> per unique value and selects the one from the URL query.
// Trips created from /admin/trips may not have a region or season yet, so
// empty values are skipped instead of becoming an "undefined" option.
const fillFilterOptions = (selectEl, values, selectedValue) => {
    if (!selectEl) {
        return;
    }

    [...new Set(values.filter(Boolean))].sort().forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = capitalize(value);
        option.selected = value === selectedValue;
        selectEl.appendChild(option);
    });
};

// Text shown when an optional trip field is missing.
const NOT_SPECIFIED = 'Not specified';

// Fills one trip card from the <template> in trips/list.ejs.
// Only "name" is required by the Trip schema, so every other field has a
// fallback (no "undefinedkm" or "Best in undefined" on the page).
const buildTripCard = (templateEl, trip) => {
    const card = templateEl.content.cloneNode(true);

    if (trip.region) {
        card.querySelector('.route-card').classList.add(trip.region);
    }
    card.querySelector('[data-field="name"]').textContent = trip.name || 'Untitled trip';
    card.querySelector('[data-field="region"]').textContent = trip.region || '';
    card.querySelector('[data-field="start-station"]').textContent = trip.startStation || NOT_SPECIFIED;
    card.querySelector('[data-field="end-station"]').textContent = trip.endStation || NOT_SPECIFIED;
    card.querySelector('[data-field="duration"]').textContent = trip.duration || NOT_SPECIFIED;
    card.querySelector('[data-field="distance"]').textContent = Number.isFinite(trip.distance)
        ? `${trip.distance}km`
        : NOT_SPECIFIED;
    card.querySelector('[data-field="description"]').textContent = trip.description || '';

    const linkEl = card.querySelector('[data-field="details-link"]');
    if (trip.id) {
        linkEl.href = `/trips/${encodeURIComponent(trip.id)}`;
    } else {
        linkEl.remove();
    }

    const seasonEl = card.querySelector('[data-field="season"]');
    if (trip.bestSeason) {
        seasonEl.classList.add(`season-${trip.bestSeason}`);
        seasonEl.textContent = `Best in ${trip.bestSeason}`;
    } else {
        seasonEl.remove();
    }

    const highlightsEl = card.querySelector('[data-field="highlights"]');
    (trip.highlights || []).forEach((highlight) => {
        const tag = document.createElement('span');
        tag.className = 'highlight-tag';
        tag.textContent = highlight;
        highlightsEl.appendChild(tag);
    });

    return card;
};

const hookTripsList = async () => {
    const listEl = document.getElementById('trips-list');
    const templateEl = document.getElementById('trip-card-template');
    const loadingEl = document.getElementById('trips-loading');
    const errorEl = document.getElementById('trips-error');

    if (!listEl || !templateEl) {
        return;
    }

    try {
        const response = await fetch('/api/trips');
        if (!response.ok) {
            throw new Error(`Failed to load trips (${response.status})`);
        }

        const payload = await response.json();
        const trips = payload.trips || [];

        // The region/season selects reload the page with ?region=...&season=...
        // (see hookRegionSorter and hookSeasonSorter), so read the filters here.
        const params = new URLSearchParams(window.location.search);
        const region = params.get('region');
        const season = params.get('season');

        fillFilterOptions(document.getElementById('region-filter'), trips.map((trip) => trip.region), region);
        fillFilterOptions(document.getElementById('season-filter'), trips.map((trip) => trip.bestSeason), season);

        const visibleTrips = trips.filter((trip) =>
            (!region || trip.region === region) && (!season || trip.bestSeason === season)
        );

        const fragment = document.createDocumentFragment();

        visibleTrips.forEach((trip) => fragment.appendChild(buildTripCard(templateEl, trip)));

        listEl.replaceChildren(fragment);
        if (loadingEl) {
            loadingEl.hidden = true;
        }
        if (visibleTrips.length === 0 && errorEl) {
            errorEl.hidden = false;
            errorEl.textContent = 'No trips match the selected filters.';
        }
    } catch (error) {
        console.error(error);
        if (loadingEl) {
            loadingEl.hidden = true;
        }
        if (errorEl) {
            errorEl.hidden = false;
            errorEl.textContent = 'Unable to load trips right now. Please try again in a moment.';
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    hookRegionSorter();
    hookSeasonSorter();
    hookTrainsCatalog();
    hookTripsList();
});