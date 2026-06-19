const express = require('express');
const cors = require('cors');
const path = require('path');
const { insertEntry, getEntries, getStats, deleteEntries } = require('./database');
const { autoConnect, getStatus, listPorts, connect, disconnect } = require('./serial');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ─── API Routes ──────────────────────────────────────────────

/**
 * GET /api/entries
 * Fetch entry logs with optional date filtering and pagination.
 * Query params: startDate, endDate (YYYY-MM-DD), page, limit
 */
app.get('/api/entries', (req, res) => {
  try {
    const { startDate, endDate, page, limit } = req.query;
    const result = getEntries({
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 25
    });
    res.json(result);
  } catch (err) {
    console.error('[API] Error fetching entries:', err.message);
    res.status(500).json({ error: 'Failed to fetch entries' });
  }
});

/**
 * GET /api/stats
 * Get dashboard statistics (total, today, last hour, last entry time).
 */
app.get('/api/stats', (req, res) => {
  try {
    const stats = getStats();
    res.json(stats);
  } catch (err) {
    console.error('[API] Error fetching stats:', err.message);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

/**
 * POST /api/entries
 * Manually add an entry (for testing without hardware).
 */
app.post('/api/entries', (req, res) => {
  try {
    const entry = insertEntry();
    res.status(201).json({ message: 'Entry logged successfully', entry });
  } catch (err) {
    console.error('[API] Error adding entry:', err.message);
    res.status(500).json({ error: 'Failed to add entry' });
  }
});

/**
 * DELETE /api/entries
 * Delete selected entries by IDs.
 * Body: { "ids": [1, 2, 3] }
 */
app.delete('/api/entries', (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'An array of entry IDs is required' });
    }
    const result = deleteEntries(ids);
    res.json({ message: `${result.deleted} entries deleted`, ...result });
  } catch (err) {
    console.error('[API] Error deleting entries:', err.message);
    res.status(500).json({ error: 'Failed to delete entries' });
  }
});

/**
 * GET /api/serial/status
 * Check current serial connection status.
 */
app.get('/api/serial/status', (req, res) => {
  res.json(getStatus());
});

/**
 * GET /api/serial/ports
 * List available serial ports.
 */
app.get('/api/serial/ports', async (req, res) => {
  try {
    const ports = await listPorts();
    res.json(ports);
  } catch (err) {
    res.status(500).json({ error: 'Failed to list ports' });
  }
});

/**
 * POST /api/serial/connect
 * Connect to a specific serial port.
 * Body: { "port": "/dev/ttyUSB0" }
 */
app.post('/api/serial/connect', (req, res) => {
  const { port } = req.body;
  if (!port) {
    return res.status(400).json({ error: 'Port path is required' });
  }
  connect(port);
  // Give it a moment to connect
  setTimeout(() => {
    res.json(getStatus());
  }, 1000);
});

/**
 * POST /api/serial/disconnect
 * Disconnect from the current serial port.
 */
app.post('/api/serial/disconnect', (req, res) => {
  disconnect();
  res.json({ message: 'Disconnected', ...getStatus() });
});

// ─── Serve index.html for root path ─────────────────────────

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// ─── Start Server ────────────────────────────────────────────

app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║     Smart Visitor Entry System — Server      ║');
  console.log('╠══════════════════════════════════════════════╣');
  console.log(`║  Dashboard:  http://localhost:${PORT}            ║`);
  console.log(`║  API Base:   http://localhost:${PORT}/api        ║`);
  console.log('╚══════════════════════════════════════════════╝');
  console.log('');

  // Auto-detect and connect to Arduino
  autoConnect();
});
