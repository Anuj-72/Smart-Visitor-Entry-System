const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const { insertEntry } = require('./database');

// Configuration — adjust these to match your Arduino setup
const BAUD_RATE = 9600;
const TRIGGER_KEYWORD = 'ENTRY'; // The string your Arduino sends when someone enters

let port = null;
let isConnected = false;
let lastError = null;

/**
 * List all available serial ports on the system.
 */
async function listPorts() {
  try {
    const ports = await SerialPort.list();
    return ports;
  } catch (err) {
    console.error('[SERIAL] Error listing ports:', err.message);
    return [];
  }
}

/**
 * Connect to a specific serial port by path (e.g., '/dev/ttyUSB0').
 */
function connect(portPath) {
  if (port && port.isOpen) {
    console.log('[SERIAL] Already connected. Disconnecting first...');
    disconnect();
  }

  try {
    port = new SerialPort({
      path: portPath,
      baudRate: BAUD_RATE,
      autoOpen: true
    });

    const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

    port.on('open', () => {
      isConnected = true;
      lastError = null;
      console.log(`[SERIAL] Connected to ${portPath} at ${BAUD_RATE} baud`);
    });

    parser.on('data', (data) => {
      const trimmed = data.trim();
      console.log(`[SERIAL] Received: "${trimmed}"`);

      if (trimmed.toUpperCase() === TRIGGER_KEYWORD) {
        console.log('[SERIAL] Entry detected! Logging...');
        insertEntry();
      }
    });

    port.on('error', (err) => {
      lastError = err.message;
      isConnected = false;
      console.error('[SERIAL] Error:', err.message);
    });

    port.on('close', () => {
      isConnected = false;
      console.log('[SERIAL] Port disconnected');
    });

  } catch (err) {
    lastError = err.message;
    isConnected = false;
    console.error('[SERIAL] Failed to connect:', err.message);
  }
}

/**
 * Disconnect from the current serial port.
 */
function disconnect() {
  if (port && port.isOpen) {
    port.close();
  }
  port = null;
  isConnected = false;
}

/**
 * Get the current serial connection status.
 */
function getStatus() {
  return {
    connected: isConnected,
    error: lastError,
    port: port ? port.path : null,
    baudRate: BAUD_RATE,
    triggerKeyword: TRIGGER_KEYWORD
  };
}

/**
 * Auto-detect and connect to the first available Arduino serial port.
 */
async function autoConnect() {
  const ports = await listPorts();

  if (ports.length === 0) {
    console.log('[SERIAL] No serial ports found. Running in manual/test mode.');
    console.log('[SERIAL] You can add entries manually via POST /api/entries');
    return;
  }

  console.log('[SERIAL] Available ports:');
  ports.forEach((p, i) => {
    console.log(`  [${i}] ${p.path} — ${p.manufacturer || 'Unknown manufacturer'}`);
  });

  // Try to find an Arduino-like port
  const arduinoPort = ports.find(p =>
    (p.manufacturer && (
      p.manufacturer.toLowerCase().includes('arduino') ||
      p.manufacturer.toLowerCase().includes('ch340') ||
      p.manufacturer.toLowerCase().includes('ftdi') ||
      p.manufacturer.toLowerCase().includes('silicon labs') ||
      p.manufacturer.toLowerCase().includes('wch')
    )) ||
    (p.path && (
      p.path.includes('ttyUSB') ||
      p.path.includes('ttyACM')
    ))
  );

  if (arduinoPort) {
    console.log(`[SERIAL] Auto-detected Arduino on ${arduinoPort.path}`);
    connect(arduinoPort.path);
  } else {
    // Fall back to the first available port
    console.log(`[SERIAL] No Arduino detected. Trying first available port: ${ports[0].path}`);
    connect(ports[0].path);
  }
}

module.exports = { listPorts, connect, disconnect, getStatus, autoConnect };
