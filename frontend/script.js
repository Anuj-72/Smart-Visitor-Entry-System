/* Smart Visitor Entry System — Frontend Logic */

const API_BASE = window.location.origin + '/api';

// State
let currentPage = 1;
let currentStartDate = '';
let currentEndDate = '';
let totalPages = 1;
let selectedIds = new Set();

// DOM Elements
const statTotalValue = document.getElementById('stat-total-value');
const statTodayValue = document.getElementById('stat-today-value');
const statTodayDate = document.getElementById('stat-today-date');
const statHourValue = document.getElementById('stat-hour-value');
const statLastEntryValue = document.getElementById('stat-last-entry-value');
const serialStatus = document.getElementById('serial-status');
const serialStatusText = document.getElementById('serial-status-text');
const entriesTbody = document.getElementById('entries-tbody');
const emptyState = document.getElementById('empty-state');
const entriesTable = document.getElementById('entries-table');
const pagination = document.getElementById('pagination');
const paginationPrev = document.getElementById('pagination-prev');
const paginationNext = document.getElementById('pagination-next');
const paginationInfo = document.getElementById('pagination-info');
const filterStartDate = document.getElementById('filter-start-date');
const filterEndDate = document.getElementById('filter-end-date');
const filterApplyBtn = document.getElementById('filter-apply-btn');
const filterClearBtn = document.getElementById('filter-clear-btn');
const addTestEntryBtn = document.getElementById('add-test-entry-btn');
const deleteSelectedBtn = document.getElementById('delete-selected-btn');
const deleteCount = document.getElementById('delete-count');
const selectAllCheckbox = document.getElementById('select-all-checkbox');


/* ─── API Helpers ──────────────────────────────────── */

async function apiFetch(endpoint, options = {}) {
  try {
    const res = await fetch(API_BASE + endpoint, options);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error(`[API] ${endpoint} failed:`, err);
    return null;
  }
}


/* ─── Stats ────────────────────────────────────────── */

async function fetchStats() {
  const stats = await apiFetch('/stats');
  if (!stats) return;

  statTotalValue.textContent = stats.total.toLocaleString();
  statTodayValue.textContent = stats.today.toLocaleString();
  statHourValue.textContent = stats.lastHour.toLocaleString();

  // Today's date for the card description
  const today = new Date();
  statTodayDate.textContent = today.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric'
  });

  // Last entry time
  if (stats.lastEntry) {
    const lastDate = new Date(stats.lastEntry.replace(' ', 'T'));
    const now = new Date();
    const diffMs = now - lastDate;
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) {
      statLastEntryValue.textContent = 'Just now';
    } else if (diffMin < 60) {
      statLastEntryValue.textContent = `${diffMin} min ago`;
    } else if (diffMin < 1440) {
      const hours = Math.floor(diffMin / 60);
      statLastEntryValue.textContent = `${hours}h ago`;
    } else {
      statLastEntryValue.textContent = lastDate.toLocaleDateString('en-IN', {
        day: 'numeric', month: 'short'
      });
    }
  } else {
    statLastEntryValue.textContent = '—';
  }
}


/* ─── Serial Status ────────────────────────────────── */

async function fetchSerialStatus() {
  const status = await apiFetch('/serial/status');
  if (!status) return;

  if (status.connected) {
    serialStatus.className = 'status-badge status-connected';
    serialStatusText.textContent = `Connected (${status.port})`;
  } else {
    serialStatus.className = 'status-badge status-disconnected';
    serialStatusText.textContent = status.error ? 'Error' : 'Disconnected';
  }
}


/* ─── Entries Table ────────────────────────────────── */

function showLoading() {
  entriesTable.style.display = 'table';
  emptyState.style.display = 'none';
  entriesTbody.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const tr = document.createElement('tr');
    tr.className = 'loading-row';
    tr.innerHTML = `
      <td class="col-checkbox">&nbsp;</td>
      <td class="col-serial">&nbsp;</td>
      <td class="col-date">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</td>
      <td class="col-time">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</td>
    `;
    entriesTbody.appendChild(tr);
  }
}

async function fetchEntries() {
  showLoading();

  let endpoint = `/entries?page=${currentPage}&limit=25`;
  if (currentStartDate) endpoint += `&startDate=${currentStartDate}`;
  if (currentEndDate) endpoint += `&endDate=${currentEndDate}`;

  const data = await apiFetch(endpoint);
  if (!data) {
    entriesTbody.innerHTML = '';
    emptyState.style.display = 'block';
    entriesTable.style.display = 'none';
    pagination.style.display = 'none';
    return;
  }

  totalPages = data.totalPages;
  currentPage = data.page;

  if (data.entries.length === 0) {
    entriesTbody.innerHTML = '';
    entriesTable.style.display = 'none';
    emptyState.style.display = 'block';
    pagination.style.display = 'none';
    return;
  }

  entriesTable.style.display = 'table';
  emptyState.style.display = 'none';
  renderEntries(data.entries, data.total, data.page);
  updatePagination();
}

function renderEntries(entries, total, page) {
  entriesTbody.innerHTML = '';
  const now = new Date();
  const startIndex = total - ((page - 1) * 25);

  entries.forEach((entry, i) => {
    const tr = document.createElement('tr');
    const entryDate = new Date(entry.timestamp.replace(' ', 'T'));

    // Highlight entries from the last 5 minutes
    const diffMin = (now - entryDate) / 60000;
    if (diffMin < 5) tr.classList.add('entry-recent');

    // Check if this entry is selected
    if (selectedIds.has(entry.id)) tr.classList.add('entry-selected');

    const dateStr = entryDate.toLocaleDateString('en-IN', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
    const timeStr = entryDate.toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });

    const serialNum = startIndex - i;
    const isChecked = selectedIds.has(entry.id) ? 'checked' : '';

    tr.innerHTML = `
      <td class="col-checkbox"><input type="checkbox" data-id="${entry.id}" ${isChecked}></td>
      <td class="col-serial">${serialNum}</td>
      <td class="col-date">${dateStr}</td>
      <td class="col-time">${timeStr}</td>
    `;

    // Checkbox change handler
    const checkbox = tr.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        selectedIds.add(entry.id);
        tr.classList.add('entry-selected');
      } else {
        selectedIds.delete(entry.id);
        tr.classList.remove('entry-selected');
      }
      updateDeleteButton();
      updateSelectAllState();
    });

    entriesTbody.appendChild(tr);
  });

  updateSelectAllState();
  updateDeleteButton();
}


/* ─── Pagination ───────────────────────────────────── */

function updatePagination() {
  if (totalPages <= 1) {
    pagination.style.display = 'none';
    return;
  }
  pagination.style.display = 'flex';
  paginationInfo.textContent = `Page ${currentPage} of ${totalPages}`;
  paginationPrev.disabled = currentPage <= 1;
  paginationNext.disabled = currentPage >= totalPages;
}

paginationPrev.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    fetchEntries();
  }
});

paginationNext.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++;
    fetchEntries();
  }
});


/* ─── Filters ──────────────────────────────────────── */

filterApplyBtn.addEventListener('click', () => {
  currentStartDate = filterStartDate.value;
  currentEndDate = filterEndDate.value;
  currentPage = 1;
  fetchEntries();
});

filterClearBtn.addEventListener('click', () => {
  filterStartDate.value = '';
  filterEndDate.value = '';
  currentStartDate = '';
  currentEndDate = '';
  currentPage = 1;
  fetchEntries();
});


/* ─── Test Entry Button ────────────────────────────── */

addTestEntryBtn.addEventListener('click', async () => {
  addTestEntryBtn.disabled = true;
  addTestEntryBtn.textContent = 'Adding...';

  const result = await apiFetch('/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });

  if (result) {
    await Promise.all([fetchStats(), fetchEntries()]);
  }

  addTestEntryBtn.disabled = false;
  addTestEntryBtn.textContent = '+ Test Entry';
});


/* ─── Selection & Deletion ─────────────────────────── */

function updateDeleteButton() {
  const count = selectedIds.size;
  if (count > 0) {
    deleteSelectedBtn.style.display = 'inline-flex';
    deleteCount.textContent = count;
  } else {
    deleteSelectedBtn.style.display = 'none';
  }
}

function updateSelectAllState() {
  const checkboxes = entriesTbody.querySelectorAll('input[type="checkbox"]');
  if (checkboxes.length === 0) {
    selectAllCheckbox.checked = false;
    selectAllCheckbox.indeterminate = false;
    return;
  }
  const checkedCount = Array.from(checkboxes).filter(cb => cb.checked).length;
  selectAllCheckbox.checked = checkedCount === checkboxes.length;
  selectAllCheckbox.indeterminate = checkedCount > 0 && checkedCount < checkboxes.length;
}

selectAllCheckbox.addEventListener('change', () => {
  const checkboxes = entriesTbody.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(cb => {
    cb.checked = selectAllCheckbox.checked;
    const id = parseInt(cb.dataset.id, 10);
    const row = cb.closest('tr');
    if (selectAllCheckbox.checked) {
      selectedIds.add(id);
      row.classList.add('entry-selected');
    } else {
      selectedIds.delete(id);
      row.classList.remove('entry-selected');
    }
  });
  updateDeleteButton();
});

deleteSelectedBtn.addEventListener('click', async () => {
  const count = selectedIds.size;
  if (count === 0) return;

  const confirmed = confirm(`Are you sure you want to delete ${count} selected ${count === 1 ? 'entry' : 'entries'}?`);
  if (!confirmed) return;

  deleteSelectedBtn.disabled = true;
  deleteSelectedBtn.textContent = 'Deleting...';

  const result = await apiFetch('/entries', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: Array.from(selectedIds) })
  });

  if (result) {
    selectedIds.clear();
    selectAllCheckbox.checked = false;
    await Promise.all([fetchStats(), fetchEntries()]);
  }

  deleteSelectedBtn.disabled = false;
  deleteSelectedBtn.innerHTML = 'Delete Selected (<span id="delete-count">0</span>)';
  deleteSelectedBtn.style.display = 'none';
});


/* ─── Auto-Refresh ─────────────────────────────────── */

// Refresh stats and serial status every 30 seconds
setInterval(() => {
  fetchStats();
  fetchSerialStatus();
}, 30000);


/* ─── Init ─────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  fetchStats();
  fetchSerialStatus();
  fetchEntries();

  // Set max date on filters to today
  const today = new Date().toISOString().split('T')[0];
  filterStartDate.max = today;
  filterEndDate.max = today;
});
