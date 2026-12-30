import type { DeviceRecord } from '../types/hardware';
import { formatVidPid } from './diagnostics';

export const COMPANION_AGENT_HTTP_URL = 'http://localhost:8765';
export const COMPANION_AGENT_WS_URL = 'ws://localhost:8765';

export type SelectiveSuspendState = 'enabled' | 'disabled' | 'unknown';

export interface OsDeviceTelemetry {
  vidPid: string;
  name: string;
  instanceId: string;
  comPort: string | null;
  status: string;
  problemCode: number;
  driverStatus: string;
  selectiveSuspend: SelectiveSuspendState;
}

export interface CompanionScanPayload {
  agentVersion: string;
  os: string;
  scannedAt: string;
  usbSelectiveSuspend: SelectiveSuspendState;
  devices: OsDeviceTelemetry[];
  simulated?: boolean;
}

export interface SafeResetCommand {
  id: string;
  title: string;
  command: string;
  note: string;
}

const HEX4_RE = /^[0-9A-F]{4}$/;

export function normalizeHex4(value?: number | string | null): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 0xffff) {
    return value.toString(16).toUpperCase().padStart(4, '0');
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/^0x/i, '').toUpperCase();
    if (HEX4_RE.test(cleaned)) return cleaned;
  }
  return null;
}

export function normalizeVidPidKey(vendorId?: number, productId?: number): string | null {
  const vid = normalizeHex4(vendorId);
  const pid = normalizeHex4(productId);
  if (!vid || !pid) return null;
  return `${vid}:${pid}`;
}

export function matchOsTelemetryForDevice(
  device: Pick<DeviceRecord, 'vendorId' | 'productId'>,
  payload: CompanionScanPayload | null,
): OsDeviceTelemetry | null {
  if (!payload) return null;
  const key = normalizeVidPidKey(device.vendorId, device.productId);
  if (!key) return null;
  return (
    payload.devices.find((item) => item.vidPid.toUpperCase() === key) ?? null
  );
}

export function describeProblemCode(problemCode: number): string {
  switch (problemCode) {
    case 0:
      return 'OK (No error)';
    case 10:
      return 'Code 10 — Device cannot start';
    case 22:
      return 'Code 22 — Device disabled';
    case 28:
      return 'Code 28 — Drivers not installed';
    case 31:
      return 'Code 31 — Driver load failure';
    case 43:
      return 'Code 43 — Device reported failure';
    case 45:
      return 'Code 45 — Device not connected';
    default:
      return `Code ${problemCode} — PnP driver warning`;
  }
}

export function createSimulatedOsScan(): CompanionScanPayload {
  return {
    agentVersion: '1.0.0-sim',
    os: 'Windows 11 Pro (Simulated)',
    scannedAt: new Date().toISOString(),
    usbSelectiveSuspend: 'enabled',
    simulated: true,
    devices: [
      {
        vidPid: '1A86:7523',
        name: 'USB-SERIAL CH340 (COM4)',
        instanceId: 'USB\\VID_1A86&PID_7523\\5&19A2F8C1&0&2',
        comPort: 'COM4',
        status: 'Error',
        problemCode: 10,
        driverStatus: 'Code 10 — Device cannot start',
        selectiveSuspend: 'enabled',
      },
      {
        vidPid: '0925:3881',
        name: 'Saleae Logic Pro 8 USB Device',
        instanceId: 'USB\\VID_0925&PID_3881\\6&3B4E2190&0&1',
        comPort: null,
        status: 'Error',
        problemCode: 43,
        driverStatus: 'Code 43 — Device reported failure',
        selectiveSuspend: 'enabled',
      },
      {
        vidPid: '0C2E:0907',
        name: 'Honeywell Voyager 1470g HID',
        instanceId: 'USB\\VID_0C2E&PID_0907\\5&2C109B2A&0&4',
        comPort: null,
        status: 'OK',
        problemCode: 0,
        driverStatus: 'OK (No error)',
        selectiveSuspend: 'disabled',
      },
    ],
  };
}

export function buildSafeResetCommands(params: {
  vendorId?: number;
  productId?: number;
  problemCode?: number;
}): SafeResetCommand[] {
  const vid = normalizeHex4(params.vendorId);
  const pid = normalizeHex4(params.productId);
  const hasVidPid = Boolean(vid && pid);
  const pattern = hasVidPid ? `*VID_${vid}&PID_${pid}*` : '*USB*';
  const label = hasVidPid ? formatVidPid(params.vendorId, params.productId) : 'target USB device';
  const codeHint =
    typeof params.problemCode === 'number' && params.problemCode > 0
      ? ` (detected ${describeProblemCode(params.problemCode)})`
      : '';

  return [
    {
      id: 'inspect-pnp',
      title: '1. Inspect matching PnP device & error code',
      command: `Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like '${pattern}' } | Select-Object Status, Problem, FriendlyName, InstanceId | Format-List`,
      note: `Verifies Windows PnP state for ${label}${codeHint} before resetting anything.`,
    },
    {
      id: 'safe-cycle',
      title: '2. Safe Disable / Enable cycle (Admin)',
      command: `$dev = Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like '${pattern}' } | Select-Object -First 1; if ($dev) { Disable-PnpDevice -InstanceId $dev.InstanceId -Confirm:$false; Start-Sleep -Seconds 2; Enable-PnpDevice -InstanceId $dev.InstanceId -Confirm:$false; Write-Host "Reset complete for $($dev.FriendlyName)" } else { Write-Host "No matching device found" }`,
      note: 'Run PowerShell as Administrator. Disconnect active serial terminals first so the port handle is free.',
    },
    {
      id: 'disable-suspend',
      title: '3. Disable USB Selective Suspend (AC & Battery)',
      command: `powercfg /SETACVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0; powercfg /SETDCVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0; powercfg /SETACTIVE SCHEME_CURRENT`,
      note: 'Prevents Windows from putting idle USB-to-serial adapters to sleep mid-session.',
    },
  ];
}

export function shouldShowSafeReset(params: {
  problemCode?: number;
  isFlapping: boolean;
  disconnectCount: number;
}): boolean {
  if (typeof params.problemCode === 'number' && params.problemCode > 0) return true;
  if (params.isFlapping) return true;
  return params.disconnectCount >= 2;
}

export function sanitizeCompanionPayload(raw: unknown): CompanionScanPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const rawDevices = Array.isArray(obj.devices) ? obj.devices : [];

  const devices: OsDeviceTelemetry[] = rawDevices
    .slice(0, 64)
    .map((entry) => {
      if (typeof entry !== 'object' || entry === null) return null;
      const d = entry as Record<string, unknown>;
      const vidPid = typeof d.vidPid === 'string' ? d.vidPid.toUpperCase().slice(0, 9) : '';
      const problemCode =
        typeof d.problemCode === 'number' && Number.isFinite(d.problemCode)
          ? Math.max(0, Math.min(99, Math.trunc(d.problemCode)))
          : 0;
      const suspendRaw = typeof d.selectiveSuspend === 'string' ? d.selectiveSuspend.toLowerCase() : 'unknown';
      const selectiveSuspend: SelectiveSuspendState =
        suspendRaw === 'enabled' ? 'enabled' : suspendRaw === 'disabled' ? 'disabled' : 'unknown';
      return {
        vidPid,
        name: typeof d.name === 'string' ? d.name.slice(0, 140) : 'USB Device',
        instanceId: typeof d.instanceId === 'string' ? d.instanceId.slice(0, 200) : '',
        comPort: typeof d.comPort === 'string' && d.comPort.trim() ? d.comPort.trim().slice(0, 16) : null,
        status: typeof d.status === 'string' ? d.status.slice(0, 40) : 'Unknown',
        problemCode,
        driverStatus:
          typeof d.driverStatus === 'string' && d.driverStatus.trim()
            ? d.driverStatus.trim().slice(0, 100)
            : describeProblemCode(problemCode),
        selectiveSuspend,
      };
    })
    .filter((item): item is OsDeviceTelemetry => item !== null);

  const globalSuspendRaw =
    typeof obj.usbSelectiveSuspend === 'string' ? obj.usbSelectiveSuspend.toLowerCase() : 'unknown';
  const usbSelectiveSuspend: SelectiveSuspendState =
    globalSuspendRaw === 'enabled'
      ? 'enabled'
      : globalSuspendRaw === 'disabled'
        ? 'disabled'
        : 'unknown';

  return {
    agentVersion: typeof obj.agentVersion === 'string' ? obj.agentVersion.slice(0, 24) : '1.0.0',
    os: typeof obj.os === 'string' ? obj.os.slice(0, 80) : 'Windows',
    scannedAt: typeof obj.scannedAt === 'string' ? obj.scannedAt.slice(0, 40) : new Date().toISOString(),
    usbSelectiveSuspend,
    devices,
  };
}

export async function probeCompanionAgent(
  baseUrl: string = COMPANION_AGENT_HTTP_URL,
  timeoutMs: number = 1200,
  fetchImpl: typeof fetch = fetch,
): Promise<{ connected: boolean; payload: CompanionScanPayload | null; reason?: string }> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const healthRes = await fetchImpl(`${baseUrl}/health`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!healthRes.ok) {
      return { connected: false, payload: null, reason: `Agent responded with HTTP ${healthRes.status}.` };
    }
    const scanRes = await fetch(`${baseUrl}/scan`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!scanRes.ok) {
      return { connected: false, payload: null, reason: `Scan endpoint returned HTTP ${scanRes.status}.` };
    }
    const json: unknown = await scanRes.json();
    const payload = sanitizeCompanionPayload(json);
    if (!payload) {
      return { connected: false, payload: null, reason: 'Agent returned an unrecognized payload format.' };
    }
    return { connected: true, payload };
  } catch {
    return {
      connected: false,
      payload: null,
      reason: 'Local companion agent is not running on http://localhost:8765.',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export const PORTDOCTOR_AGENT_PS1 = `# PortDoctor Local Companion Agent (Windows PowerShell)
# Runs strictly on http://localhost:8765/ to expose PnP USB health, COM ports,
# driver error codes (Code 10/28/43), and USB Selective Suspend state to PortDoctor.
# Press Ctrl+C to stop.

$ErrorActionPreference = 'SilentlyContinue'
$prefix = 'http://localhost:8765/'
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "PortDoctor Companion Agent listening on $prefix" -ForegroundColor Cyan
Write-Host "Endpoints: /health  and  /scan  (Press Ctrl+C to stop)" -ForegroundColor DarkGray

function Get-UsbSelectiveSuspendState {
  try {
    $out = powercfg /QUERY SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 | Out-String
    if ($out -match 'Current AC Power Setting Index:\\s*0x00000001') { return 'enabled' }
    if ($out -match 'Current AC Power Setting Index:\\s*0x00000000') { return 'disabled' }
  } catch {}
  return 'unknown'
}

function Get-ScanPayload {
  $suspendState = Get-UsbSelectiveSuspendState
  $items = @()
  $pnpDevices = Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match '^USB\\\\VID_([0-9A-Fa-f]{4})&PID_([0-9A-Fa-f]{4})' }
  foreach ($d in $pnpDevices) {
    if ($d.InstanceId -match 'VID_([0-9A-Fa-f]{4})&PID_([0-9A-Fa-f]{4})') {
      $vidPid = "$($matches[1].ToUpper()):$($matches[2].ToUpper())"
      $com = $null
      if ($d.FriendlyName -match '\\((COM\\d+)\\)') { $com = $matches[1] }
      $code = 0
      if ($null -ne $d.ConfigManagerErrorCode) { $code = [int]$d.ConfigManagerErrorCode }
      $driverText = if ($code -eq 0) { 'OK (No error)' } else { "Code $code — PnP driver issue" }
      $items += [ordered]@{
        vidPid = $vidPid
        name = [string]$d.FriendlyName
        instanceId = [string]$d.InstanceId
        comPort = $com
        status = [string]$d.Status
        problemCode = $code
        driverStatus = $driverText
        selectiveSuspend = $suspendState
      }
    }
  }
  return [ordered]@{
    agentVersion = '1.0.0'
    os = [System.Environment]::OSVersion.VersionString
    scannedAt = (Get-Date).ToUniversalTime().ToString('o')
    usbSelectiveSuspend = $suspendState
    devices = $items
  }
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    $res.Headers.Add('Access-Control-Allow-Origin', '*')
    $res.Headers.Add('Access-Control-Allow-Methods', 'GET, OPTIONS')
    $res.Headers.Add('Access-Control-Allow-Headers', 'Content-Type')
    $res.ContentType = 'application/json; charset=utf-8'

    if ($req.HttpMethod -eq 'OPTIONS') {
      $res.StatusCode = 204
      $res.Close()
      continue
    }

    if ($req.Url.AbsolutePath -eq '/health') {
      $body = '{"ok":true,"agent":"portdoctor-ps1","version":"1.0.0"}'
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } elseif ($req.Url.AbsolutePath -eq '/scan') {
      $json = Get-ScanPayload | ConvertTo-Json -Depth 5 -Compress
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
      $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"error":"Not found"}')
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $res.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
`;
