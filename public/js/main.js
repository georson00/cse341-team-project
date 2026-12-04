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

document.addEventListener('DOMContentLoaded', () => {
    hookRegionSorter();
    hookSeasonSorter();
    hookTrainsCatalog();
});