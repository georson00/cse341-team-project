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
    const controlsForm = document.getElementById('trains-controls');
    const searchInput = document.getElementById('trains-search-input');
    const typeSelect = document.getElementById('trains-type-select');
    const powerSelect = document.getElementById('trains-power-select');
    const sortSelect = document.getElementById('trains-sort-select');
    const resetBtn = document.getElementById('trains-reset-btn');

    if (!listEl || !templateEl) {
        return;
    }

    const pageSize = 10;
    const urlParams = new URLSearchParams(window.location.search);
    const state = {
        page: Math.max(1, Number.parseInt(urlParams.get('page') || '1', 10) || 1),
        q: urlParams.get('q') || '',
        type: urlParams.get('type') || '',
        powerSource: urlParams.get('powerSource') || '',
        sort: urlParams.get('sort') || 'name',
    };

    if (searchInput) searchInput.value = state.q;
    if (typeSelect) typeSelect.value = state.type;
    if (powerSelect) powerSelect.value = state.powerSource;
    if (sortSelect) sortSelect.value = state.sort;

    const syncUrl = () => {
        const nextUrl = new URL(window.location.href);
        const entries = {
            page: state.page > 1 ? String(state.page) : '',
            q: state.q,
            type: state.type,
            powerSource: state.powerSource,
            sort: state.sort && state.sort !== 'name' ? state.sort : '',
        };
        Object.entries(entries).forEach(([key, val]) => {
            if (val) nextUrl.searchParams.set(key, val);
            else nextUrl.searchParams.delete(key);
        });
        window.history.replaceState({}, '', nextUrl.toString());
    };

    const loadPage = async () => {
        if (loadingEl) loadingEl.hidden = false;
        if (errorEl) {
            errorEl.hidden = true;
            errorEl.textContent = '';
        }

        try {
            const query = new URLSearchParams({
                page: String(state.page),
                limit: String(pageSize),
                sort: state.sort || 'name',
            });
            if (state.q) query.set('q', state.q);
            if (state.type) query.set('type', state.type);
            if (state.powerSource) query.set('powerSource', state.powerSource);

            const response = await fetch(`/api/trains?${query.toString()}`);
            if (!response.ok) throw new Error(`Failed to load trains (${response.status})`);

            const payload = await response.json();
            const trains = payload.trains || [];
            const pagination = payload.pagination || {};
            const currentPage = pagination.page || state.page;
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

            if (trains.length === 0) {
                const emptyMsg = document.createElement('p');
                emptyMsg.className = 'trains-state';
                emptyMsg.textContent = 'No trains match your current search or filter criteria.';
                listEl.replaceChildren(emptyMsg);
            } else {
                listEl.replaceChildren(fragment);
            }

            syncUrl();

            if (paginationEl) {
                const hasItemsOrPages = totalPages > 0 || trains.length > 0;
                paginationEl.hidden = !hasItemsOrPages;
                if (pageInfoEl) pageInfoEl.textContent = `Page ${currentPage} of ${Math.max(1, totalPages)}`;
                if (prevBtn) {
                    prevBtn.disabled = !pagination.hasPreviousPage;
                    prevBtn.onclick = () => { state.page = currentPage - 1; loadPage(); };
                }
                if (nextBtn) {
                    nextBtn.disabled = !pagination.hasNextPage;
                    nextBtn.onclick = () => { state.page = currentPage + 1; loadPage(); };
                }
            }

            if (loadingEl) loadingEl.hidden = true;
        } catch (error) {
            if (loadingEl) loadingEl.hidden = true;
            if (paginationEl) paginationEl.hidden = true;
            if (errorEl) {
                errorEl.hidden = false;
                errorEl.textContent = 'Unable to load trains right now. Please try again in a moment.';
            }
        }
    };

    const applyControls = () => {
        state.q = searchInput ? searchInput.value.trim() : '';
        state.type = typeSelect ? typeSelect.value : '';
        state.powerSource = powerSelect ? powerSelect.value : '';
        state.sort = sortSelect && sortSelect.value ? sortSelect.value : 'name';
        state.page = 1;
        loadPage();
    };

    if (controlsForm) {
        controlsForm.addEventListener('submit', (event) => {
            event.preventDefault();
            applyControls();
        });
    }
    if (typeSelect) typeSelect.addEventListener('change', applyControls);
    if (powerSelect) powerSelect.addEventListener('change', applyControls);
    if (sortSelect) sortSelect.addEventListener('change', applyControls);

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            state.q = '';
            state.type = '';
            state.powerSource = '';
            state.sort = 'name';
            state.page = 1;
            if (searchInput) searchInput.value = '';
            if (typeSelect) typeSelect.value = '';
            if (powerSelect) powerSelect.value = '';
            if (sortSelect) sortSelect.value = 'name';
            loadPage();
        });
    }

    await loadPage();
};

document.addEventListener('DOMContentLoaded', () => {
    hookRegionSorter();
    hookSeasonSorter();
    hookTrainsCatalog();
});