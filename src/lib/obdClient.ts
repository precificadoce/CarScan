import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import type { ObdDtcCode, ObdPidReadings } from '../types/diagnostic';
import { lookupLocalDtc } from './dtcDictionary';
import { OBD_SENSOR_CATALOG } from './obdSensorCatalog';

// Known ELM327 BLE GATT services & characteristics
const BLE_PROFILES = [
  {
    service: '0000fff0-0000-1000-8000-00805f9b34fb',
    notify: '0000fff1-0000-1000-8000-00805f9b34fb',
    write: '0000fff2-0000-1000-8000-00805f9b34fb',
  },
  {
    service: '0000ffe0-0000-1000-8000-00805f9b34fb',
    notify: '0000ffe1-0000-1000-8000-00805f9b34fb',
    write: '0000ffe1-0000-1000-8000-00805f9b34fb',
  },
  {
    service: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    notify: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
    write: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  },
];

export type ObdConnectionMode = 'desconectado' | 'bluetooth' | 'usb' | 'manual';

export function isNativeAppPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isWebBluetoothSupported(): boolean {
  return isNativeAppPlatform() || (typeof navigator !== 'undefined' && 'bluetooth' in navigator);
}

export function isWebSerialSupported(): boolean {
  return !isNativeAppPlatform() && typeof navigator !== 'undefined' && 'serial' in navigator;
}

function cleanObdResponse(raw: string): string {
  return raw
    .replace(/\r|\n/g, ' ')
    .replace(/>/g, '')
    .replace(/SEARCHING\.\.\./gi, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

function hexBytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i + 1 < str.length; i += 2) {
    const val = parseInt(str.slice(i, i + 2), 16);
    if (!Number.isNaN(val)) bytes.push(val);
  }
  return bytes;
}

function decodeDtcBytes(byte1: number, byte2: number): string | null {
  if (byte1 === 0 && byte2 === 0) return null;
  const prefixes = ['P', 'C', 'B', 'U'];
  const prefix = prefixes[(byte1 >> 6) & 0x03];
  const d2 = ((byte1 >> 4) & 0x03).toString(16).toUpperCase();
  const d3 = (byte1 & 0x0f).toString(16).toUpperCase();
  const d4 = ((byte2 >> 4) & 0x0f).toString(16).toUpperCase();
  const d5 = (byte2 & 0x0f).toString(16).toUpperCase();
  return `${prefix}${d2}${d3}${d4}${d5}`;
}

export function parseDtcResponse(raw: string, status: ObdDtcCode['status']): ObdDtcCode[] {
  const cleaned = cleanObdResponse(raw);
  if (!cleaned || cleaned.includes('NODATA') || cleaned.includes('ERROR')) return [];

  const modeHeader = status === 'armazenado' ? '43' : status === 'pendente' ? '47' : '4A';
  const idx = cleaned.indexOf(modeHeader);
  if (idx === -1) return [];

  const payload = cleaned.slice(idx + 2);
  const bytes = hexBytes(payload);
  const results: ObdDtcCode[] = [];
  const seen = new Set<string>();

  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = decodeDtcBytes(bytes[i], bytes[i + 1]);
    if (code && !seen.has(code)) {
      seen.add(code);
      results.push({
        code,
        status,
        description: lookupLocalDtc(code),
      });
    }
  }
  return results;
}

export function parsePidResponse(pidHex: string, raw: string): number | undefined {
  const cleaned = cleanObdResponse(raw);
  if (!cleaned || cleaned.includes('NODATA') || cleaned.includes('ERROR')) return undefined;
  const header = `41${pidHex.toUpperCase()}`;
  const idx = cleaned.indexOf(header);
  if (idx === -1) return undefined;
  const bytes = hexBytes(cleaned.slice(idx + 4));
  if (bytes.length === 0) return undefined;

  const A = bytes[0];
  const B = bytes.length > 1 ? bytes[1] : 0;

  switch (pidHex.toUpperCase()) {
    case '0C': // RPM
      return bytes.length >= 2 ? Math.round(((A * 256) + B) / 4) : undefined;
    case '0D': // Vehicle speed km/h
      return A;
    case '05': // Coolant temp °C
      return A - 40;
    case '0F': // Intake air temp °C
      return A - 40;
    case '04': // Calculated engine load %
      return Number(((A * 100) / 255).toFixed(1));
    case '11': // Throttle position %
      return Number(((A * 100) / 255).toFixed(1));
    case '0B': // Intake manifold absolute pressure kPa
      return A;
    case '10': // MAF g/s
      return bytes.length >= 2 ? Number((((A * 256) + B) / 100).toFixed(2)) : undefined;
    case '06': // Short term fuel trim Bank 1 %
    case '07': // Long term fuel trim Bank 1 %
      return Number((((A - 128) * 100) / 128).toFixed(1));
    case '42': // Control module voltage V
      return bytes.length >= 2 ? Number((((A * 256) + B) / 1000).toFixed(2)) : undefined;
    case '0A': // Fuel pressure (gauge) kPa
      return A * 3;
    case '0E': // Timing advance degrees
      return Number(((A / 2) - 64).toFixed(1));
    case '14': // O2 Sensor 1 Voltage
    case '15': // O2 Sensor 2 Voltage
      return Number((A / 200).toFixed(2));
    case '1F': // Run time since engine start (s)
      return bytes.length >= 2 ? (A * 256) + B : undefined;
    case '21': // Distance traveled with MIL on (km)
    case '31': // Distance since codes cleared (km)
      return bytes.length >= 2 ? (A * 256) + B : undefined;
    case '23': // Fuel Rail Gauge Pressure (kPa)
      return bytes.length >= 2 ? ((A * 256) + B) * 10 : undefined;
    case '2F': // Fuel Tank Level Input (%)
    case '49': // Accelerator pedal position D (%)
      return Number(((A * 100) / 255).toFixed(1));
    case '33': // Barometric pressure (kPa)
      return A;
    case '3C': // Catalyst Temperature Bank 1 Sensor 1 (°C)
      return bytes.length >= 2 ? Math.round((((A * 256) + B) / 10) - 40) : undefined;
    case '5C': // Engine oil temperature (°C)
      return A - 40;
    case 'A6': // Odometer (km) - SAE J1979-2 newer vehicles (0.1 km/bit)
      if (bytes.length < 4) return undefined;
      return Math.round(((bytes[0] * 16777216) + (bytes[1] * 65536) + (bytes[2] * 256) + bytes[3]) / 10);
    default:
      return undefined;
  }
}

/**
 * Decodes an OBD-II Mode 01 supported-PIDs bitmask (0100, 0120, 0140, 0160, 0180, 01A0).
 */
export function parseSupportedPidBitmask(basePidHex: string, raw: string): string[] {
  const cleaned = cleanObdResponse(raw);
  if (!cleaned || cleaned.includes('NODATA') || cleaned.includes('ERROR')) return [];
  const header = `41${basePidHex.toUpperCase()}`;
  const idx = cleaned.indexOf(header);
  if (idx === -1) return [];
  const bytes = hexBytes(cleaned.slice(idx + 4));
  if (bytes.length < 4) return [];

  const baseNum = parseInt(basePidHex, 16);
  const supported: string[] = [];
  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    const byteVal = bytes[byteIdx];
    for (let bit = 0; bit < 8; bit++) {
      if ((byteVal & (0x80 >> bit)) !== 0) {
        const pidNum = baseNum + byteIdx * 8 + bit + 1;
        supported.push(pidNum.toString(16).toUpperCase().padStart(2, '0'));
      }
    }
  }
  return supported;
}

/**
 * Decodes Mode 09 PID 02 VIN response from both flat single-line and ISO-TP multi-frame ELM327 output.
 */
export function parseVinResponse(raw: string): string | null {
  if (!raw || /NODATA|ERROR|UNABLETOCONNECT/i.test(raw.replace(/\s+/g, ''))) {
    return null;
  }

  // Strip ISO-TP frame prefixes like "0:", "1:", "2:" and headers "49 02 01"
  const lines = raw
    .split(/\r|\n/)
    .map((l) => l.trim().replace(/>/g, ''))
    .filter((l) => l.length > 0 && !/SEARCHING/i.test(l));

  const strippedHex = lines
    .map((line) => line.replace(/^[0-9A-F]:\s*/i, ''))
    .join('')
    .replace(/\s+/g, '')
    .toUpperCase();

  // Remove ISO-TP length prefix (e.g., 014) right before 490201 if present
  const markerIdx = strippedHex.indexOf('490201');
  const altMarkerIdx = markerIdx === -1 ? strippedHex.indexOf('4902') : -1;

  let payloadHex = '';
  if (markerIdx !== -1) {
    payloadHex = strippedHex.slice(markerIdx + 6);
  } else if (altMarkerIdx !== -1) {
    payloadHex = strippedHex.slice(altMarkerIdx + 6);
  } else {
    return null;
  }

  const bytes = hexBytes(payloadHex);
  const chars: string[] = [];
  for (const b of bytes) {
    if (b >= 0x30 && b <= 0x39) chars.push(String.fromCharCode(b));
    else if (b >= 0x41 && b <= 0x5a && b !== 0x49 && b !== 0x4f && b !== 0x51) {
      chars.push(String.fromCharCode(b));
    }
  }

  const candidate = chars.join('').slice(0, 17);
  if (/^[A-HJ-NPR-Z0-9]{17}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

export function parseFuelTypeResponse(
  raw: string
): 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'hibrido' | 'eletrico' | undefined {
  const cleaned = cleanObdResponse(raw);
  const idx = cleaned.indexOf('4151');
  if (idx === -1) return undefined;
  const bytes = hexBytes(cleaned.slice(idx + 4));
  if (bytes.length === 0) return undefined;
  const code = bytes[0];
  if (code === 1) return 'gasolina';
  if (code === 4) return 'diesel';
  if (code === 6) return 'eletrico';
  if (code === 11 || code === 17 || code === 18) return 'flex';
  if (code === 5 || code === 19) return 'etanol';
  if (code >= 20 && code <= 23) return 'hibrido';
  return undefined;
}

export class Elm327Connection {
  private mode: 'bluetooth' | 'bluetooth-native' | 'usb' | null = null;
  private bleDevice: BluetoothDevice | null = null;
  private bleWriteChar: BluetoothRemoteGATTCharacteristic | null = null;
  private nativeDeviceId: string | null = null;
  private nativeServiceUuid: string | null = null;
  private nativeNotifyUuid: string | null = null;
  private nativeWriteUuid: string | null = null;
  private nativeWriteWithoutResponse = false;
  private serialPort: SerialPort | null = null;
  private serialWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private serialReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private buffer = '';
  private decoder = new TextDecoder();
  private encoder = new TextEncoder();
  private pendingResolve: ((value: string) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  public deviceName = '';

  private handleIncomingChunk(chunk: string) {
    this.buffer += chunk;
    if (this.buffer.includes('>')) {
      const response = this.buffer;
      this.buffer = '';
      if (this.pendingTimer) {
        clearTimeout(this.pendingTimer);
        this.pendingTimer = null;
      }
      const resolver = this.pendingResolve;
      this.pendingResolve = null;
      resolver?.(response);
    }
  }

  private async connectNativeBluetooth(): Promise<string> {
    await BleClient.initialize({ androidNeverForLocation: false });

    const device = await BleClient.requestDevice({
      optionalServices: BLE_PROFILES.map((p) => p.service),
    });

    await BleClient.connect(device.deviceId);

    const services = await BleClient.getServices(device.deviceId);

    let chosenService = '';
    let chosenNotify = '';
    let chosenWrite = '';
    let useWriteWithoutResponse = false;

    // 1. Try known ELM327 BLE profiles first
    for (const profile of BLE_PROFILES) {
      const svc = services.find((s) => s.uuid.toLowerCase() === profile.service.toLowerCase());
      if (!svc) continue;
      const notifyChar = svc.characteristics.find(
        (c) => c.uuid.toLowerCase() === profile.notify.toLowerCase()
      );
      const writeChar = svc.characteristics.find(
        (c) => c.uuid.toLowerCase() === profile.write.toLowerCase()
      );
      if (notifyChar && writeChar) {
        chosenService = svc.uuid;
        chosenNotify = notifyChar.uuid;
        chosenWrite = writeChar.uuid;
        useWriteWithoutResponse = Boolean(
          writeChar.properties.writeWithoutResponse && !writeChar.properties.write
        );
        break;
      }
    }

    // 2. Fallback: find any custom UART-like service exposing notify + write
    if (!chosenService) {
      for (const svc of services) {
        const notifyChar = svc.characteristics.find(
          (c) => c.properties.notify || c.properties.indicate
        );
        const writeChar = svc.characteristics.find(
          (c) => c.properties.write || c.properties.writeWithoutResponse
        );
        if (notifyChar && writeChar) {
          chosenService = svc.uuid;
          chosenNotify = notifyChar.uuid;
          chosenWrite = writeChar.uuid;
          useWriteWithoutResponse = Boolean(
            writeChar.properties.writeWithoutResponse && !writeChar.properties.write
          );
          break;
        }
      }
    }

    if (!chosenService || !chosenNotify || !chosenWrite) {
      await BleClient.disconnect(device.deviceId).catch(() => {});
      throw new Error(
        'Adaptador pareado, mas nenhum canal serial ELM327 BLE compatível foi encontrado. Confirme se o adaptador é Bluetooth LE (4.0/5.0).'
      );
    }

    await BleClient.startNotifications(device.deviceId, chosenService, chosenNotify, (value) => {
      this.handleIncomingChunk(this.decoder.decode(value));
    });

    this.mode = 'bluetooth-native';
    this.nativeDeviceId = device.deviceId;
    this.nativeServiceUuid = chosenService;
    this.nativeNotifyUuid = chosenNotify;
    this.nativeWriteUuid = chosenWrite;
    this.nativeWriteWithoutResponse = useWriteWithoutResponse;
    this.deviceName = device.name || 'ELM327 Bluetooth';

    await this.initializeAdapter();
    return this.deviceName;
  }

  async connectBluetooth(): Promise<string> {
    if (isNativeAppPlatform()) {
      return this.connectNativeBluetooth();
    }

    const bt = navigator.bluetooth;
    if (!bt) {
      throw new Error('Web Bluetooth não está disponível neste navegador. Use Chrome ou Edge em desktop/Android, ou instale o APK do CarScan.');
    }

    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_PROFILES.map((p) => p.service),
    });

    if (!device.gatt) {
      throw new Error('O dispositivo selecionado não expõe interface GATT Bluetooth LE.');
    }

    const server = await device.gatt.connect();
    let foundProfile: { notifyChar: BluetoothRemoteGATTCharacteristic; writeChar: BluetoothRemoteGATTCharacteristic } | null = null;

    for (const profile of BLE_PROFILES) {
      try {
        const service = await server.getPrimaryService(profile.service);
        const notifyChar = await service.getCharacteristic(profile.notify);
        const writeChar = await service.getCharacteristic(profile.write);
        foundProfile = { notifyChar, writeChar };
        break;
      } catch {
        // Try next known ELM327 BLE UUID profile
      }
    }

    if (!foundProfile) {
      device.gatt.disconnect();
      throw new Error('Adaptador conectado, mas nenhum serviço serial ELM327 BLE compatível foi encontrado.');
    }

    await foundProfile.notifyChar.startNotifications();
    foundProfile.notifyChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
      const target = ev.target as unknown as { value?: DataView | null };
      if (target?.value) {
        this.handleIncomingChunk(this.decoder.decode(target.value));
      }
    });

    this.mode = 'bluetooth';
    this.bleDevice = device;
    this.bleWriteChar = foundProfile.writeChar;
    this.deviceName = device.name || 'ELM327 Bluetooth';

    await this.initializeAdapter();
    return this.deviceName;
  }

  async connectSerial(baudRate = 38400): Promise<string> {
    if (!isWebSerialSupported()) {
      throw new Error('Web Serial (USB) não está disponível neste navegador. Use Chrome ou Edge no computador.');
    }

    const port = await navigator.serial.requestPort();
    await port.open({ baudRate });

    if (!port.readable || !port.writable) {
      throw new Error('Não foi possível abrir leitura/escrita na porta serial USB selecionada.');
    }

    this.mode = 'usb';
    this.serialPort = port;
    this.serialWriter = port.writable.getWriter();
    this.serialReader = port.readable.getReader();
    this.deviceName = `ELM327 USB (${baudRate} bps)`;

    // Background read loop
    (async () => {
      try {
        while (this.serialReader) {
          const { value, done } = await this.serialReader.read();
          if (done) break;
          if (value) {
            this.handleIncomingChunk(this.decoder.decode(value));
          }
        }
      } catch {
        // Reader closed during disconnect
      }
    })();

    await this.initializeAdapter();
    return this.deviceName;
  }

  async sendCommand(cmd: string, timeoutMs = 4000): Promise<string> {
    if (!this.mode) throw new Error('Nenhum adaptador OBD-II conectado.');
    this.buffer = '';

    const data = this.encoder.encode(`${cmd.trim()}\r`);
    const responsePromise = new Promise<string>((resolve) => {
      this.pendingResolve = resolve;
      this.pendingTimer = setTimeout(() => {
        const partial = this.buffer;
        this.buffer = '';
        this.pendingResolve = null;
        this.pendingTimer = null;
        resolve(partial);
      }, timeoutMs);
    });

    if (this.mode === 'bluetooth-native' && this.nativeDeviceId && this.nativeServiceUuid && this.nativeWriteUuid) {
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (this.nativeWriteWithoutResponse) {
        await BleClient.writeWithoutResponse(this.nativeDeviceId, this.nativeServiceUuid, this.nativeWriteUuid, view);
      } else {
        await BleClient.write(this.nativeDeviceId, this.nativeServiceUuid, this.nativeWriteUuid, view);
      }
    } else if (this.mode === 'bluetooth' && this.bleWriteChar) {
      if (this.bleWriteChar.properties.writeWithoutResponse) {
        await this.bleWriteChar.writeValueWithoutResponse(data);
      } else {
        await this.bleWriteChar.writeValue(data);
      }
    } else if (this.mode === 'usb' && this.serialWriter) {
      await this.serialWriter.write(data);
    }

    return responsePromise;
  }

  private async initializeAdapter() {
    await this.sendCommand('ATZ', 3000);
    await this.sendCommand('ATE0', 1500);
    await this.sendCommand('ATL0', 1500);
    await this.sendCommand('ATS0', 1500);
    await this.sendCommand('ATH0', 1500);
    await this.sendCommand('ATSP0', 2500);
  }

  async readAllDtcs(): Promise<ObdDtcCode[]> {
    const storedRaw = await this.sendCommand('03', 4500);
    const pendingRaw = await this.sendCommand('07', 4500);
    const permanentRaw = await this.sendCommand('0A', 4500);

    const combined = [
      ...parseDtcResponse(storedRaw, 'armazenado'),
      ...parseDtcResponse(pendingRaw, 'pendente'),
      ...parseDtcResponse(permanentRaw, 'permanente'),
    ];

    const unique = new Map<string, ObdDtcCode>();
    for (const item of combined) {
      if (!unique.has(item.code)) unique.set(item.code, item);
    }
    return Array.from(unique.values());
  }

  async clearDtcs(): Promise<boolean> {
    const resp = await this.sendCommand('04', 4500);
    const cleaned = cleanObdResponse(resp);
    return cleaned.includes('44') || cleaned.includes('OK');
  }

  async readSupportedPids(): Promise<string[]> {
    const blocks = ['00', '20', '40', '60', '80', 'A0'];
    const supported = new Set<string>();
    for (const base of blocks) {
      const resp = await this.sendCommand(`01${base}`, 2000);
      const list = parseSupportedPidBitmask(base, resp);
      for (const pid of list) supported.add(pid);
      // If the next bitmask marker (e.g. "20" after querying "00") isn't supported, stop probing
      const nextBlockNum = (parseInt(base, 16) + 0x20).toString(16).toUpperCase().padStart(2, '0');
      if (base !== 'A0' && !supported.has(nextBlockNum)) break;
    }
    return Array.from(supported);
  }

  async readLivePids(knownSupported?: string[]): Promise<{
    readings: ObdPidReadings;
    supportedPids: string[];
  }> {
    let supportedList = knownSupported ?? [];
    if (!knownSupported || knownSupported.length === 0) {
      try {
        supportedList = await this.readSupportedPids();
      } catch {
        supportedList = [];
      }
    }

    const supportedSet = new Set(supportedList.map((p) => p.toUpperCase()));
    const queries = supportedSet.size > 0
      ? OBD_SENSOR_CATALOG.filter((s) => supportedSet.has(s.pid))
      : OBD_SENSOR_CATALOG;

    const readings: ObdPidReadings = {};
    for (const q of queries) {
      const resp = await this.sendCommand(`01${q.pid}`, 1800);
      const val = parsePidResponse(q.pid, resp);
      if (val !== undefined) {
        readings[q.key] = val;
        supportedSet.add(q.pid);
      }
    }
    return { readings, supportedPids: Array.from(supportedSet) };
  }

  async readVin(): Promise<string | null> {
    try {
      const resp = await this.sendCommand('0902', 5000);
      return parseVinResponse(resp);
    } catch {
      return null;
    }
  }

  async readOdometerKm(): Promise<number | undefined> {
    try {
      const resp = await this.sendCommand('01A6', 2000);
      return parsePidResponse('A6', resp);
    } catch {
      return undefined;
    }
  }

  async readFuelType(): Promise<'flex' | 'gasolina' | 'etanol' | 'diesel' | 'hibrido' | 'eletrico' | undefined> {
    try {
      const resp = await this.sendCommand('0151', 1800);
      return parseFuelTypeResponse(resp);
    } catch {
      return undefined;
    }
  }

  async disconnect(): Promise<void> {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.pendingResolve = null;

    if (this.mode === 'bluetooth-native' && this.nativeDeviceId) {
      try {
        if (this.nativeServiceUuid && this.nativeNotifyUuid) {
          await BleClient.stopNotifications(this.nativeDeviceId, this.nativeServiceUuid, this.nativeNotifyUuid);
        }
        await BleClient.disconnect(this.nativeDeviceId);
      } catch {
        // Ignore disconnect cleanup errors
      }
    }
    this.nativeDeviceId = null;
    this.nativeServiceUuid = null;
    this.nativeNotifyUuid = null;
    this.nativeWriteUuid = null;
    this.nativeWriteWithoutResponse = false;

    if (this.bleDevice?.gatt?.connected) {
      this.bleDevice.gatt.disconnect();
    }
    this.bleDevice = null;
    this.bleWriteChar = null;

    try {
      await this.serialReader?.cancel();
      this.serialReader?.releaseLock();
      this.serialWriter?.releaseLock();
      await this.serialPort?.close();
    } catch {
      // Ignore already-closed errors
    }
    this.serialReader = null;
    this.serialWriter = null;
    this.serialPort = null;
    this.mode = null;
    this.deviceName = '';
  }

  isConnected(): boolean {
    return this.mode !== null;
  }
}

// Minimal TypeScript ambient types for Web Bluetooth & Web Serial
interface BluetoothRemoteGATTCharacteristic {
  value: DataView | null;
  properties: { writeWithoutResponse: boolean };
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  addEventListener(type: string, listener: (ev: Event) => void): void;
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
}

interface BluetoothRemoteGATTService {
  getCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristic>;
}

interface BluetoothRemoteGATTServer {
  connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BluetoothRemoteGATTService>;
}

interface BluetoothDevice {
  name?: string;
  gatt?: BluetoothRemoteGATTServer;
}

interface SerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

declare global {
  interface Navigator {
    bluetooth?: {
      requestDevice(options: {
        acceptAllDevices?: boolean;
        optionalServices?: string[];
      }): Promise<BluetoothDevice>;
    };
  }
}
