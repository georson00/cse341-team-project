// Loads users from /api/users and lets the signed-in person edit or delete them.
// Everything updates on the page without a refresh.

const container = document.querySelector('#users-admin');
const statusEl = document.querySelector('#users-status');
const tableEl = document.querySelector('#users-table');
const bodyEl = document.querySelector('#users-body');
const paginationEl = document.querySelector('#users-pagination');
const prevButton = document.querySelector('#users-prev');
const nextButton = document.querySelector('#users-next');
const pageInfoEl = document.querySelector('#users-page-info');

const filterForm = document.querySelector('#users-filter'); // only on the admin view
const searchInput = document.querySelector('#users-search');
const roleSelect = document.querySelector('#users-role');
const clearButton = document.querySelector('#users-clear');

const PAGE_SIZE = 10;

const currentUserId = container.dataset.currentUserId;
const isAdmin = container.dataset.isAdmin === 'true';

let users = [];

// Which page of users is showing.
const state = { page: 1, q: '', role: '' };

// Only the newest request is allowed to update the page, so a slow, old response can't overwrite it.
let latestRequest = 0;

function showMessage(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('users-error', isError);
}

// One place for every API call: sends the session cookie, sends people who are signed out
// to the login page, and turns network failures into a normal error result.
async function callApi(url, options = {}) {
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: { 'Content-Type': 'application/json' }
    });

    if (response.status === 401) {
      window.location.assign('/login');
      return { ok: false, redirected: true };
    }

    let data = null;
    if (response.status !== 204) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }

    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { message: 'Network error. Please try again.' } };
  }
}

function makeCell(text) {
  const cell = document.createElement('td');
  cell.textContent = text ?? ''; // textContent (not innerHTML) so user data can't inject HTML
  return cell;
}

function makeButton(label, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString() : '';
}

// A normal (read-only) table row with Edit and Delete buttons.
function buildRow(user) {
  const row = document.createElement('tr');
  row.dataset.userId = user.id;
  row.append(
    makeCell(user.displayName),
    makeCell(user.username),
    makeCell(user.email),
    makeCell(user.role),
    makeCell(formatDate(user.createdAt))
  );

  const actions = document.createElement('td');
  actions.append(
    makeButton('Edit', 'users-action', () => row.replaceWith(buildEditRow(user))),
    makeButton('Delete', 'users-action users-danger', () => removeUser(user))
  );
  row.append(actions);

  return row;
}

// The same row, but with input boxes and Save / Cancel buttons.
function buildEditRow(user) {
  const row = document.createElement('tr');
  row.className = 'users-editing';
  const fields = {};

  const makeInputCell = (name, value, type = 'text') => {
    const input = document.createElement('input');
    input.name = name;
    input.type = type;
    input.value = value;
    input.required = true;
    input.setAttribute('aria-label', name);
    fields[name] = input;

    const cell = document.createElement('td');
    cell.append(input);
    return cell;
  };

  row.append(
    makeInputCell('displayName', user.displayName),
    makeInputCell('username', user.username),
    makeInputCell('email', user.email, 'email')
  );

  // Only admins can change roles, and nobody can change their own.
  if (isAdmin && user.id !== currentUserId) {
    const select = document.createElement('select');
    select.name = 'role';
    select.setAttribute('aria-label', 'role');
    for (const roleName of ['customer', 'admin']) {
      const option = document.createElement('option');
      option.value = roleName;
      option.textContent = roleName;
      option.selected = roleName === user.role;
      select.append(option);
    }
    fields.role = select;

    const roleCell = document.createElement('td');
    roleCell.append(select);
    row.append(roleCell);
  } else {
    row.append(makeCell(user.role));
  }

  row.append(makeCell(formatDate(user.createdAt)));

  const actions = document.createElement('td');
  actions.append(
    makeButton('Save', 'users-action', () => saveUser(user, fields)),
    makeButton('Cancel', 'users-action', () => row.replaceWith(buildRow(user)))
  );
  row.append(actions);

  return row;
}

function renderRows() {
  bodyEl.replaceChildren(...users.map(buildRow));
  tableEl.hidden = users.length === 0;
}

function renderPagination(meta, shownCount) {
  const totalPages = Math.max(meta.totalPages, 1);
  const first = shownCount === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const last = shownCount === 0 ? 0 : first + shownCount - 1;

  pageInfoEl.textContent = `Page ${meta.page} of ${totalPages} (showing ${first}-${last} of ${meta.totalItems})`;
  prevButton.disabled = !meta.hasPrevPage;
  nextButton.disabled = !meta.hasNextPage;
  paginationEl.hidden = meta.totalItems === 0;
}

async function loadUsers(successMessage = '') {
  const requestNumber = ++latestRequest;
  const params = new URLSearchParams({
    page: String(state.page),
    limit: String(PAGE_SIZE),
    sort: 'username'
  });
  // Only send filters that are in use.
  if (state.q) {
    params.set('q', state.q);
  }
  if (state.role) {
    params.set('role', state.role);
  }
  const result = await callApi(`/api/users?${params}`);

  if (requestNumber !== latestRequest || result.redirected) {
    return;
  }
  if (!result.ok) {
    showMessage(result.status === 403 ? 'Access denied.' : result.data?.message || 'Unable to load users.', true);
    return;
  }

  const { users: pageUsers, meta } = result.data;

  // The page we asked for no longer exists (for example, the last user on it was deleted): go back.
  if (pageUsers.length === 0 && meta.totalItems > 0 && meta.page > 1) {
    state.page = meta.totalPages;
    await loadUsers(successMessage);
    return;
  }

  users = pageUsers;
  renderRows();
  renderPagination(meta, users.length);
  const emptyText = state.q || state.role ? 'No users match your search.' : 'No users found.';
  showMessage(users.length === 0 ? emptyText : successMessage);
}

async function saveUser(user, fields) {
  const body = {};
  for (const [name, input] of Object.entries(fields)) {
    body[name] = input.value;
  }

  const result = await callApi(`/api/users/${encodeURIComponent(user.id)}`, {
    method: 'PUT',
    body: JSON.stringify(body)
  });

  if (result.redirected) {
    return;
  }
  if (!result.ok) {
    // Stay in edit mode so they can fix the problem.
    showMessage(result.data?.message || 'Unable to save changes.', true);
    return;
  }

  await loadUsers(`Saved changes for ${result.data.user.displayName}.`);
}

async function removeUser(user) {
  if (!window.confirm(`Delete ${user.displayName} (${user.username})? This cannot be undone.`)) {
    return;
  }

  const result = await callApi(`/api/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });

  if (result.redirected) {
    return;
  }
  if (!result.ok) {
    showMessage(result.data?.message || 'Unable to delete the user.', true);
    return;
  }

  // Deleting your own account also signs you out, so leave this page.
  if (user.id === currentUserId) {
    window.location.assign('/');
    return;
  }

  await loadUsers(`Deleted ${user.displayName}.`);
}

if (filterForm) {
  // Searching or changing the role always starts again from page 1.
  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    state.q = searchInput.value.trim();
    state.role = roleSelect.value;
    state.page = 1;
    loadUsers();
  });

  // Picking a role applies right away; the keyword waits for the Search button.
  roleSelect.addEventListener('change', () => {
    filterForm.requestSubmit();
  });

  clearButton.addEventListener('click', () => {
    filterForm.reset();
    state.q = '';
    state.role = '';
    state.page = 1;
    loadUsers();
  });
}

prevButton.addEventListener('click', () => {
  state.page -= 1;
  loadUsers();
});

nextButton.addEventListener('click', () => {
  state.page += 1;
  loadUsers();
});

loadUsers();
