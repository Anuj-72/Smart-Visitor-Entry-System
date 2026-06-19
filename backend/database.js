const Database = require('better-sqlite3');
const path = require('path');

// Database file lives alongside the backend code
const DB_PATH = path.join(__dirname, 'visitor_entries.db');

const db = new Database(DB_PATH);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Create the entries table if it doesn't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  )
`);

console.log(`[DB] SQLite database ready at ${DB_PATH}`);

/**
 * Insert a new entry with the current timestamp.
 * Returns the inserted row.
 */
function insertEntry() {
  const stmt = db.prepare(`INSERT INTO entries (timestamp) VALUES (datetime('now', 'localtime'))`);
  const result = stmt.run();
  const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(result.lastInsertRowid);
  console.log(`[DB] New entry logged: #${entry.id} at ${entry.timestamp}`);
  return entry;
}

/**
 * Get entries with optional date filtering and pagination.
 * @param {Object} options
 * @param {string} [options.startDate] - Filter entries from this date (YYYY-MM-DD)
 * @param {string} [options.endDate]   - Filter entries up to this date (YYYY-MM-DD)
 * @param {number} [options.page]      - Page number (1-indexed)
 * @param {number} [options.limit]     - Entries per page (default 25)
 * @returns {{ entries: Array, total: number, page: number, totalPages: number }}
 */
function getEntries({ startDate, endDate, page = 1, limit = 25 } = {}) {
  let whereClause = '';
  const params = {};

  if (startDate && endDate) {
    // endDate is inclusive — we go up to the end of that day
    whereClause = `WHERE date(timestamp) >= @startDate AND date(timestamp) <= @endDate`;
    params.startDate = startDate;
    params.endDate = endDate;
  } else if (startDate) {
    whereClause = `WHERE date(timestamp) >= @startDate`;
    params.startDate = startDate;
  } else if (endDate) {
    whereClause = `WHERE date(timestamp) <= @endDate`;
    params.endDate = endDate;
  }

  // Get total count for pagination
  const countStmt = db.prepare(`SELECT COUNT(*) as total FROM entries ${whereClause}`);
  const { total } = countStmt.get(params);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const offset = (safePage - 1) * limit;

  // Fetch the entries, newest first
  const entriesStmt = db.prepare(`
    SELECT * FROM entries ${whereClause}
    ORDER BY timestamp DESC
    LIMIT @limit OFFSET @offset
  `);
  const entries = entriesStmt.all({ ...params, limit, offset });

  return { entries, total, page: safePage, totalPages };
}

/**
 * Get dashboard statistics.
 * @returns {{ total: number, today: number, lastHour: number, lastEntry: string|null }}
 */
function getStats() {
  const total = db.prepare('SELECT COUNT(*) as count FROM entries').get().count;

  const today = db.prepare(`
    SELECT COUNT(*) as count FROM entries
    WHERE date(timestamp) = date('now', 'localtime')
  `).get().count;

  const lastHour = db.prepare(`
    SELECT COUNT(*) as count FROM entries
    WHERE timestamp >= datetime('now', 'localtime', '-1 hour')
  `).get().count;

  const lastEntryRow = db.prepare(`
    SELECT timestamp FROM entries ORDER BY timestamp DESC LIMIT 1
  `).get();

  return {
    total,
    today,
    lastHour,
    lastEntry: lastEntryRow ? lastEntryRow.timestamp : null
  };
}

/**
 * Delete entries by their IDs.
 * @param {number[]} ids - Array of entry IDs to delete
 * @returns {{ deleted: number }}
 */
function deleteEntries(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { deleted: 0 };
  }

  // Use a transaction for bulk delete
  const placeholders = ids.map(() => '?').join(', ');
  const stmt = db.prepare(`DELETE FROM entries WHERE id IN (${placeholders})`);
  const result = stmt.run(...ids);
  console.log(`[DB] Deleted ${result.changes} entries`);
  return { deleted: result.changes };
}

module.exports = { db, insertEntry, getEntries, getStats, deleteEntries };
