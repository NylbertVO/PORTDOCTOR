import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ShieldCheck } from 'lucide-react';
import type {
  DemoScenarioId,
  DeviceRecord,
  HardwareEvent,
  TransportType,
} from './types/hardware';
import {
  analyzeFlapping,
  buildDiagnosticReport,
  buildPlainEnglishApiExplanation,
  classifyDeviceHealth,
  formatCompactSummary,
  formatDebugReportText,
  formatVidPid,
  parseEnvironmentInfo,
} from './utils/diagnostics';
import { lookupUsbChipset } from './data/usbVendors';
import {
  detectBrowserApiSupport,
  getAuthorizedHardwareDevices,
  requestRealDevice,
  subscribeBleDisconnects,
  subscribeHardwareEvents,
} from './utils/browserApis';
import { createDemoSnapshot } from './utils/demoData';
import {
  getDeviceProfile,
  getDisplayDeviceName,
  loadDeviceProfiles,
  saveDeviceProfiles,
  upsertDeviceProfile,
  type DeviceProfileMap,
} from './utils/deviceProfiles';
import type { BaudProbeResult, StabilityTestResult } from './utils/serialUtils';
import {
  createSimulatedOsScan,
  matchOsTelemetryForDevice,
  probeCompanionAgent,
  type CompanionScanPayload,
} from './utils/companionAgent';
import {
  loadSessionHistory,
  saveSessionHistory,
  type SessionSnapshot,
} from './utils/sessionHistory';
import {
  buildShareableUrl,
  decodeSharedSnapshot,
  type SharedSnapshot,
} from './utils/shareLink';
import { Header } from './components/Header';
import { ScannerPanel, type ScanFeedback } from './components/ScannerPanel';
import { FlappingBanner } from './components/FlappingBanner';
import { DeviceDashboard, type DeviceFilterType } from './components/DeviceDashboard';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { SerialMonitor } from './components/SerialMonitor';
import { EventTimeline } from './components/EventTimeline';
import { ExportModal } from './components/ExportModal';
import { PrintableCard } from './components/PrintableCard';
import { OsDeepScanPanel } from './components/OsDeepScanPanel';
import { HistoryDiffPanel } from './components/HistoryDiffPanel';
import { SharedReportBanner } from './components/SharedReportBanner';
import { SelfTestDrawer } from './components/SelfTestDrawer';

const CHECKLIST_STORAGE_KEY = 'portdoctor_checklist_v1';

function loadSavedChecklist(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as Record<string, boolean>;
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return {};
}

export default function App() {
  const apiSupport = useMemo(() => detectBrowserApiSupport(), []);
  const environment = useMemo(() => {
    const isIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    return parseEnvironmentInfo(
      navigator.userAgent,
      navigator.platform,
      window.isSecureContext,
      isIframe,
    );
  }, []);

  const [isDemoMode, setIsDemoMode] = useState(false);
  const [activeScenario, setActiveScenario] = useState<DemoScenarioId>('all_demo');

  const [realDevices, setRealDevices] = useState<DeviceRecord[]>([]);
  const [realEvents, setRealEvents] = useState<HardwareEvent[]>([]);

  const [demoDevices, setDemoDevices] = useState<DeviceRecord[]>([]);
  const [demoEvents, setDemoEvents] = useState<HardwareEvent[]>([]);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<DeviceFilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [scanningApi, setScanningApi] = useState<TransportType | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [checkedStepKeys, setCheckedStepKeys] = useState<Record<string, boolean>>(loadSavedChecklist);
  const [profiles, setProfiles] = useState<DeviceProfileMap>(loadDeviceProfiles);
  const [stabilityResults, setStabilityResults] = useState<Record<string, StabilityTestResult>>({});
  const [baudProbeResults, setBaudProbeResults] = useState<Record<string, BaudProbeResult[]>>({});
  const [agentStatus, setAgentStatus] = useState<'offline' | 'checking' | 'connected' | 'simulated'>('offline');
  const [osPayload, setOsPayload] = useState<CompanionScanPayload | null>(null);
  const [agentMessage, setAgentMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<SessionSnapshot[]>(loadSessionHistory);
  const [sharedSnapshot, setSharedSnapshot] = useState<SharedSnapshot | null>(() =>
    typeof window !== 'undefined' ? decodeSharedSnapshot(window.location.hash) : null,
  );
  const [exportOpen, setExportOpen] = useState(false);
  const [selfTestOpen, setSelfTestOpen] = useState(false);
  const [quickCopied, setQuickCopied] = useState(false);

  const eventSeqRef = useRef(0);
  const nextEventId = useCallback((prefix: string) => {
    eventSeqRef.current += 1;
    return `${prefix}-${Date.now()}-${eventSeqRef.current}`;
  }, []);

  // Persist checklist progress locally
  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedStepKeys));
    } catch {
      // Ignore storage write errors.
    }
  }, [checkedStepKeys]);

  // Persist custom device nicknames & notes by VID:PID
  useEffect(() => {
    saveDeviceProfiles(profiles);
  }, [profiles]);

  // Persist session history snapshots locally
  useEffect(() => {
    saveSessionHistory(history);
  }, [history]);

  // Listen for URL hash changes containing a shared diagnostic snapshot
  useEffect(() => {
    const handleHashChange = () => {
      setSharedSnapshot(decodeSharedSnapshot(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Load previously authorized real devices and subscribe to live connect/disconnect events
  useEffect(() => {
    let cancelled = false;
    getAuthorizedHardwareDevices().then((found) => {
      if (cancelled || found.length === 0) return;
      setRealDevices(found);
      setSelectedDeviceId((prev) => prev ?? found[0].id);
      setRealEvents((prev) => [
        {
          id: nextEventId('init'),
          deviceName: 'PortDoctor Scanner',
          transport: 'system',
          type: 'scan',
          message: `Found ${found.length} previously authorized hardware ${found.length === 1 ? 'device' : 'devices'}.`,
          timestamp: Date.now(),
          isSimulated: false,
        },
        ...prev,
      ]);
    });

    const unsubscribe = subscribeHardwareEvents({
      onConnect: (device) => {
        const now = Date.now();
        setRealDevices((prev) => {
          const existing = prev.find((item) => item.id === device.id);
          if (existing) {
            return prev.map((item) =>
              item.id === device.id
                ? {
                    ...item,
                    connected: true,
                    status: existing.disconnectCount >= 2 ? 'warning' : 'connected',
                    lastEventAt: now,
                    lastEventType: 'connect',
                  }
                : item,
            );
          }
          return [device, ...prev];
        });
        setRealEvents((prev) => [
          {
            id: nextEventId('connect'),
            deviceId: device.id,
            deviceName: device.name,
            transport: device.transport,
            type: 'connect',
            message: 'Device connected and enumerated.',
            timestamp: now,
            isSimulated: false,
          },
          ...prev.slice(0, 199),
        ]);
      },
      onDisconnect: (device) => {
        const now = Date.now();
        setRealDevices((prev) => {
          const existing = prev.find((item) => item.id === device.id);
          if (!existing) {
            return [{ ...device, disconnectCount: 1, lastEventAt: now }, ...prev];
          }
          return prev.map((item) =>
            item.id === device.id
              ? {
                  ...item,
                  connected: false,
                  status: 'disconnected',
                  disconnectCount: item.disconnectCount + 1,
                  lastEventAt: now,
                  lastEventType: 'disconnect',
                }
              : item,
          );
        });
        setRealEvents((prev) => [
          {
            id: nextEventId('disconnect'),
            deviceId: device.id,
            deviceName: device.name,
            transport: device.transport,
            type: 'disconnect',
            message: 'Device disconnected from host port.',
            timestamp: now,
            isSimulated: false,
          },
          ...prev.slice(0, 199),
        ]);
      },
    });

    const unsubscribeBle = subscribeBleDisconnects((device) => {
      const now = Date.now();
      setRealDevices((prev) => {
        const existing = prev.find((item) => item.id === device.id);
        if (!existing) {
          return [{ ...device, disconnectCount: 1, lastEventAt: now }, ...prev];
        }
        return prev.map((item) =>
          item.id === device.id
            ? {
                ...item,
                connected: false,
                status: 'disconnected',
                disconnectCount: item.disconnectCount + 1,
                lastEventAt: now,
                lastEventType: 'disconnect',
              }
            : item,
        );
      });
      setRealEvents((prev) => [
        {
          id: nextEventId('ble-disconnect'),
          deviceId: device.id,
          deviceName: device.name,
          transport: 'bluetooth',
          type: 'disconnect',
          message: 'BLE GATT server disconnected (out of range or link dropped).',
          timestamp: now,
          isSimulated: false,
        },
        ...prev.slice(0, 199),
      ]);
    });

    return () => {
      cancelled = true;
      unsubscribe();
      unsubscribeBle();
    };
  }, [nextEventId]);

  // Refresh relative timestamps every 15s
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const devices = isDemoMode ? demoDevices : realDevices;
  const events = isDemoMode ? demoEvents : realEvents;

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null,
    [devices, selectedDeviceId],
  );

  const report = useMemo(
    () =>
      buildDiagnosticReport({
        mode: isDemoMode ? 'demo' : 'live',
        environment,
        apiSupport,
        devices,
        events,
      }),
    [apiSupport, devices, environment, events, isDemoMode],
  );

  const handleToggleDemoMode = (enabled: boolean) => {
    setIsDemoMode(enabled);
    setFeedback(null);
    setFilterType('all');
    setSearchQuery('');

    if (enabled) {
      const snapshot = createDemoSnapshot(activeScenario);
      setDemoDevices(snapshot.devices);
      setDemoEvents(snapshot.events);
      setSelectedDeviceId(snapshot.devices[0]?.id ?? null);
    } else {
      setSelectedDeviceId(realDevices[0]?.id ?? null);
      if (agentStatus === 'simulated') {
        setAgentStatus('offline');
        setOsPayload(null);
      }
    }
  };

  const handleSelectScenario = (scenario: DemoScenarioId) => {
    setActiveScenario(scenario);
    const snapshot = createDemoSnapshot(scenario);
    setDemoDevices(snapshot.devices);
    setDemoEvents(snapshot.events);
    setSelectedDeviceId(snapshot.devices[0]?.id ?? null);
    setFilterType('all');
  };

  const handleScanApi = async (api: TransportType) => {
    const entry = apiSupport.find((item) => item.api === api);
    const apiLabel = entry?.label ?? api.toUpperCase();

    if (api === 'bluetooth' && isDemoMode) {
      const now = Date.now();
      const simBle: DeviceRecord = {
        id: 'sim-ble-sensor',
        name: 'nRF52 Env Sensor (BLE)',
        manufacturer: 'Bluetooth LE (GATT)',
        productName: 'GATT Device · 84% Battery',
        transport: 'bluetooth',
        status: 'connected',
        connected: true,
        disconnectCount: 0,
        lastEventAt: now,
        lastEventType: 'connect',
        isSimulated: true,
        apiPermissionState: 'granted',
        busNote: 'Battery Service: 84%',
        bleId: 'AA:BB:CC:11:22:33',
        batteryLevel: 84,
      };
      setDemoDevices((prev) => {
        const exists = prev.some((d) => d.id === simBle.id);
        return exists
          ? prev.map((d) => (d.id === simBle.id ? { ...simBle, disconnectCount: d.disconnectCount } : d))
          : [simBle, ...prev];
      });
      setSelectedDeviceId(simBle.id);
      setDemoEvents((prev) => [
        {
          id: nextEventId('sim-ble-conn'),
          deviceId: simBle.id,
          deviceName: simBle.name,
          transport: 'bluetooth',
          type: 'connect',
          message: 'Simulated BLE GATT device paired (Battery Level: 84%).',
          timestamp: now,
          isSimulated: true,
        },
        ...prev.slice(0, 199),
      ]);
      setFeedback({
        kind: 'success',
        title: `${simBle.name} connected (simulated)`,
        detail: 'Watching simulated gattserverdisconnected events and Battery Service telemetry (84%).',
      });
      return;
    }

    if (!entry?.available) {
      setFeedback({
        kind: 'unsupported',
        title: `${apiLabel} is unavailable in this browser`,
        detail: `${entry?.reason ?? 'Not supported here.'} You can switch on Demo / Simulate Mode above to test diagnostics right away.`,
      });
      return;
    }

    setScanningApi(api);
    setFeedback(null);

    try {
      const found = await requestRealDevice(api);
      if (found.length === 0) {
        setFeedback({
          kind: 'cancelled',
          title: `No ${apiLabel} device selected`,
          detail: 'The device picker closed without selecting a device. Check your cable and try again.',
        });
        return;
      }

      const now = Date.now();
      setIsDemoMode(false);
      setRealDevices((prev) => {
        const merged = [...prev];
        for (const dev of found) {
          const idx = merged.findIndex((item) => item.id === dev.id);
          if (idx >= 0) {
            merged[idx] = {
              ...merged[idx],
              connected: true,
              status: merged[idx].disconnectCount >= 2 ? 'warning' : 'connected',
              lastEventAt: now,
              lastEventType: 'connect',
            };
          } else {
            merged.unshift(dev);
          }
        }
        return merged;
      });
      setSelectedDeviceId(found[0].id);
      setRealEvents((prev) => [
        {
          id: nextEventId('scan-ok'),
          deviceId: found[0].id,
          deviceName: found[0].name,
          transport: api,
          type: 'scan',
          message: `Authorized via ${apiLabel} (${found.length} ${found.length === 1 ? 'device' : 'devices'}).`,
          timestamp: now,
          isSimulated: false,
        },
        ...prev.slice(0, 199),
      ]);
      setFeedback({
        kind: 'success',
        title: `${found[0].name} authorized`,
        detail: `PortDoctor is now watching live ${apiLabel} connect and disconnect events for this device.`,
      });
    } catch (error) {
      const explained = buildPlainEnglishApiExplanation(api, error);
      setFeedback(explained);
      setRealEvents((prev) => [
        {
          id: nextEventId('scan-err'),
          deviceName: `${apiLabel} Scan`,
          transport: api,
          type: explained.kind === 'cancelled' ? 'scan' : 'warning',
          message: explained.title,
          timestamp: Date.now(),
          isSimulated: false,
        },
        ...prev.slice(0, 199),
      ]);
    } finally {
      setScanningApi(null);
    }
  };

  const handleToggleStep = (stepKey: string) => {
    setCheckedStepKeys((prev) => ({
      ...prev,
      [stepKey]: !prev[stepKey],
    }));
  };

  const handleResetChecklist = (deviceId: string) => {
    setCheckedStepKeys((prev) => {
      const next: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(`${deviceId}:`)) next[k] = v;
      }
      return next;
    });
  };

  const handleSimulateFlap = (deviceId: string) => {
    const now = Date.now();
    const target = demoDevices.find((d) => d.id === deviceId);
    if (!target) return;

    setDemoDevices((prev) =>
      prev.map((d) =>
        d.id === deviceId
          ? {
              ...d,
              connected: false,
              status: 'disconnected',
              disconnectCount: d.disconnectCount + 1,
              lastEventAt: now,
              lastEventType: 'disconnect',
            }
          : d,
      ),
    );
    setDemoEvents((prev) => [
      {
        id: nextEventId('sim-drop'),
        deviceId: target.id,
        deviceName: target.name,
        transport: target.transport,
        type: 'disconnect',
        message: `Simulated sudden disconnect (#${target.disconnectCount + 1}) — flapping cable check triggered.`,
        timestamp: now,
        isSimulated: true,
      },
      ...prev.slice(0, 199),
    ]);
  };

  const handleSimulateReconnect = (deviceId: string) => {
    const now = Date.now();
    const target = demoDevices.find((d) => d.id === deviceId);
    if (!target) return;

    setDemoDevices((prev) =>
      prev.map((d) => {
        if (d.id !== deviceId) return d;
        const nextStatus = d.disconnectCount >= 1 || d.simulatedFault ? 'warning' : 'connected';
        return {
          ...d,
          connected: true,
          status: nextStatus,
          lastEventAt: now,
          lastEventType: 'connect',
        };
      }),
    );
    setDemoEvents((prev) => [
      {
        id: nextEventId('sim-reconn'),
        deviceId: target.id,
        deviceName: target.name,
        transport: target.transport,
        type: 'connect',
        message: 'Simulated re-enumeration complete on laptop port.',
        timestamp: now,
        isSimulated: true,
      },
      ...prev.slice(0, 199),
    ]);
  };

  const handleSimulateBurst = () => {
    const target =
      demoDevices.find((d) => d.id === 'sim-serial-ch340') ??
      demoDevices.find((d) => d.connected) ??
      demoDevices[0];
    if (!target) return;
    const now = Date.now();

    setDemoDevices((prev) =>
      prev.map((d) =>
        d.id === target.id
          ? {
              ...d,
              connected: true,
              status: 'warning',
              disconnectCount: d.disconnectCount + 2,
              simulatedFault: d.simulatedFault ?? 'flaky_cable',
              lastEventAt: now,
              lastEventType: 'connect',
            }
          : d,
      ),
    );
    setSelectedDeviceId(target.id);
    setDemoEvents((prev) => [
      {
        id: nextEventId('sim-burst-2'),
        deviceId: target.id,
        deviceName: target.name,
        transport: target.transport,
        type: 'connect',
        message: `Re-attached after flap (total drops: ${target.disconnectCount + 2}).`,
        timestamp: now,
        isSimulated: true,
      },
      {
        id: nextEventId('sim-burst-1'),
        deviceId: target.id,
        deviceName: target.name,
        transport: target.transport,
        type: 'disconnect',
        message: 'Rapid disconnect burst detected — check cable strain relief.',
        timestamp: now - 1_500,
        isSimulated: true,
      },
      ...prev.slice(0, 199),
    ]);
  };

  const handleSimulateBrownout = () => {
    const target =
      demoDevices.find((d) => d.id === 'sim-usb-logic') ??
      demoDevices.find((d) => d.transport === 'usb') ??
      demoDevices[0];
    if (!target) return;
    const now = Date.now();

    setDemoDevices((prev) =>
      prev.map((d) =>
        d.id === target.id
          ? {
              ...d,
              connected: false,
              status: 'disconnected',
              disconnectCount: d.disconnectCount + 1,
              simulatedFault: 'power_brownout',
              lastEventAt: now,
              lastEventType: 'disconnect',
            }
          : d,
      ),
    );
    setSelectedDeviceId(target.id);
    setDemoEvents((prev) => [
      {
        id: nextEventId('sim-bo'),
        deviceId: target.id,
        deviceName: target.name,
        transport: target.transport,
        type: 'error',
        message: 'Over-current / voltage droop event — device reset on unpowered hub.',
        timestamp: now,
        isSimulated: true,
      },
      ...prev.slice(0, 199),
    ]);
  };

  const handleClearLog = () => {
    if (isDemoMode) setDemoEvents([]);
    else setRealEvents([]);
  };

  const handleQuickCopy = async () => {
    const text = formatDebugReportText(report);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setQuickCopied(true);
    window.setTimeout(() => setQuickCopied(false), 2000);
  };

  const handleQuickDownload = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `portdoctor-report-${report.generatedAt.replace(/[:.]/g, '-').slice(0, 19)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveProfile = (device: DeviceRecord, nickname: string, notes: string) => {
    setProfiles((prev) => upsertDeviceProfile(prev, device, nickname, notes));
  };

  const handleStabilityComplete = (deviceId: string, result: StabilityTestResult) => {
    setStabilityResults((prev) => ({ ...prev, [deviceId]: result }));
    const dev = devices.find((d) => d.id === deviceId);
    const label = dev ? getDisplayDeviceName(dev, profiles) : 'Device';
    const evtType = result.severity === 'emerald' ? 'scan' : result.severity === 'amber' ? 'warning' : 'error';
    const entry: HardwareEvent = {
      id: nextEventId('stress'),
      deviceId,
      deviceName: label,
      transport: dev?.transport ?? 'system',
      type: evtType,
      message: `Stability test (${result.durationSec}s): ${result.scoreLabel} (${result.dropsDuringTest} drops).`,
      timestamp: Date.now(),
      isSimulated: isDemoMode,
    };
    if (isDemoMode) setDemoEvents((prev) => [entry, ...prev.slice(0, 199)]);
    else setRealEvents((prev) => [entry, ...prev.slice(0, 199)]);
  };

  const handleSerialActivity = (payload: {
    deviceName: string;
    message: string;
    type: 'connect' | 'disconnect' | 'warning';
  }) => {
    const entry: HardwareEvent = {
      id: nextEventId('ser-act'),
      deviceName: payload.deviceName,
      transport: 'serial',
      type: payload.type,
      message: payload.message,
      timestamp: Date.now(),
      isSimulated: isDemoMode,
    };
    if (isDemoMode) setDemoEvents((prev) => [entry, ...prev.slice(0, 199)]);
    else setRealEvents((prev) => [entry, ...prev.slice(0, 199)]);
  };

  const handleProbeAgent = async () => {
    setAgentStatus('checking');
    setAgentMessage(null);
    const result = await probeCompanionAgent();
    if (result.connected && result.payload) {
      setAgentStatus('connected');
      setOsPayload(result.payload);
      setAgentMessage(null);
      return;
    }
    setAgentStatus('offline');
    setOsPayload(null);
    setAgentMessage(
      result.reason ??
        'Local companion agent is not running on http://localhost:8765. Download portdoctor-agent.ps1 to inspect OS PnP status.',
    );
  };

  const handleSimulateOsScan = () => {
    setAgentStatus('simulated');
    setOsPayload(createSimulatedOsScan());
    setAgentMessage(null);
  };

  const handleProbeComplete = (deviceId: string, results: BaudProbeResult[]) => {
    setBaudProbeResults((prev) => ({ ...prev, [deviceId]: results }));
  };

  const summarizeBaudProbe = (
    results?: BaudProbeResult[],
  ): { summary: string; verdict: SessionSnapshot['baudProbeVerdict'] } => {
    if (!results || results.length === 0) return { summary: 'Not probed', verdict: 'none' };
    const readable = results.find((r) => r.verdict === 'readable');
    if (readable) return { summary: `${readable.baudRate} baud (Readable)`, verdict: 'readable' };
    const noisy = results.find((r) => r.verdict === 'noisy');
    if (noisy) return { summary: 'Framing noise only', verdict: 'noisy' };
    return { summary: 'No response', verdict: 'empty' };
  };

  const healthyCount = report.summary.connectedCount;
  const warningCount = report.summary.warningCount;
  const disconnectedCount = report.summary.disconnectedCount;
  const flappingAlerts = analyzeFlapping(devices, events).map((alert) => {
    const dev = devices.find((d) => d.id === alert.deviceId);
    return dev ? { ...alert, deviceName: getDisplayDeviceName(dev, profiles) } : alert;
  });
  const selectedDiagnosis = selectedDevice
    ? classifyDeviceHealth(selectedDevice, events)
    : null;
  const selectedFlapAlert = selectedDevice
    ? flappingAlerts.find((alert) => alert.deviceId === selectedDevice.id)
    : undefined;
  const selectedChipset = selectedDevice
    ? lookupUsbChipset(selectedDevice.vendorId, selectedDevice.productId)
    : null;
  const selectedProfile = selectedDevice
    ? getDeviceProfile(selectedDevice, profiles)
    : null;
  const selectedDisplayName = selectedDevice
    ? getDisplayDeviceName(selectedDevice, profiles)
    : '';
  const selectedStabilityResult = selectedDevice
    ? stabilityResults[selectedDevice.id] ?? null
    : null;
  const selectedOsTelemetry = selectedDevice
    ? matchOsTelemetryForDevice(selectedDevice, osPayload)
    : null;
  const selectedBaudSummary = selectedDevice
    ? summarizeBaudProbe(baudProbeResults[selectedDevice.id])
    : { summary: 'Not probed', verdict: 'none' as const };
  const compactSummary =
    selectedDevice && selectedDiagnosis
      ? formatCompactSummary({
          device: { ...selectedDevice, name: selectedDisplayName },
          diagnosis: selectedDiagnosis,
          chipset: selectedChipset,
          disconnectsIn60s: selectedFlapAlert?.disconnectsIn60s ?? 0,
        })
      : undefined;

  const handleCaptureSnapshot = (label: string) => {
    if (!selectedDevice || !selectedDiagnosis) return;
    const snap: SessionSnapshot = {
      id: nextEventId('snap'),
      label,
      createdAt: new Date().toISOString(),
      mode: isDemoMode ? 'demo' : 'live',
      deviceId: selectedDevice.id,
      deviceName: selectedDisplayName,
      vidPid: formatVidPid(selectedDevice.vendorId, selectedDevice.productId),
      status: selectedDiagnosis.status,
      disconnectCount: selectedDevice.disconnectCount,
      stabilityLabel: selectedStabilityResult?.scoreLabel ?? 'Not tested',
      stabilitySeverity: selectedStabilityResult?.severity ?? 'none',
      baudProbeSummary: selectedBaudSummary.summary,
      baudProbeVerdict: selectedBaudSummary.verdict,
      osDriverStatus: selectedOsTelemetry?.driverStatus ?? 'Not scanned',
      osProblemCode: selectedOsTelemetry?.problemCode ?? null,
      osComPort: selectedOsTelemetry?.comPort ?? null,
      osSelectiveSuspend: selectedOsTelemetry?.selectiveSuspend ?? 'unknown',
    };
    setHistory((prev) => [snap, ...prev.slice(0, 39)]);
  };

  const handleDeleteSnapshot = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  const handleCopyShareLink = async () => {
    const dev = selectedDevice;
    const diag = selectedDiagnosis;
    const payload: SharedSnapshot = {
      v: 1,
      generatedAt: new Date().toISOString(),
      deviceName: dev ? selectedDisplayName : 'PortDoctor Session',
      vidPid: dev ? formatVidPid(dev.vendorId, dev.productId) : '0x---- : 0x----',
      transport: dev?.transport ?? 'usb',
      status: diag?.status ?? 'connected',
      headline:
        diag?.headline ?? `${report.summary.totalDevices} devices tracked`,
      likelyCause:
        diag?.likelyCause ?? 'Review connected devices and disconnect timeline in PortDoctor.',
      disconnectCount: dev ? dev.disconnectCount : report.summary.totalDisconnectEvents,
      disconnectsIn60s: selectedFlapAlert?.disconnectsIn60s ?? 0,
      chipsetName: selectedChipset?.chipsetName,
      driverQuirk: selectedChipset?.driverQuirk,
      stabilityLabel: selectedStabilityResult?.scoreLabel,
      baudProbeSummary:
        selectedBaudSummary.verdict !== 'none' ? selectedBaudSummary.summary : undefined,
      osComPort: selectedOsTelemetry?.comPort ?? null,
      osDriverStatus: selectedOsTelemetry?.driverStatus,
      osSelectiveSuspend: selectedOsTelemetry?.selectiveSuspend,
      topFixes: diag ? diag.checklist.slice(0, 4).map((s) => s.title) : [],
    };
    const url = buildShareableUrl(window.location.href, payload);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement('textarea');
      area.value = url;
      area.setAttribute('readonly', 'true');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
  };

  const handleDismissSharedSnapshot = () => {
    setSharedSnapshot(null);
    if (window.location.hash.startsWith('#report=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  return (
    <>
    <div id="top" className="no-print min-h-screen bg-[#090C10] text-[#F1F5F9] flex flex-col">
      <Header onOpenExport={() => setExportOpen(true)} />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 py-6 sm:px-8 sm:py-8 space-y-6">
        {/* Shared Snapshot Banner when opened from #report=... */}
        {sharedSnapshot && (
          <SharedReportBanner
            snapshot={sharedSnapshot}
            onDismiss={handleDismissSharedSnapshot}
          />
        )}

        {/* Live Hardware Scanner + Mode Toggle */}
        <ScannerPanel
          apiSupport={apiSupport}
          isDemoMode={isDemoMode}
          activeScenario={activeScenario}
          scanningApi={scanningApi}
          feedback={feedback}
          onScanApi={handleScanApi}
          onToggleDemoMode={handleToggleDemoMode}
          onSelectScenario={handleSelectScenario}
          onDismissFeedback={() => setFeedback(null)}
          onOpenSelfTest={() => setSelfTestOpen(true)}
        />

        {/* Optional Local Companion Agent Bridge ("OS Deep Scan" Mode) */}
        <OsDeepScanPanel
          agentStatus={agentStatus}
          payload={osPayload}
          statusMessage={agentMessage}
          isDemoMode={isDemoMode}
          onProbeAgent={handleProbeAgent}
          onUseSimulatedOsScan={handleSimulateOsScan}
        />

        {/* Quiet 4-Column Summary Strip (tabular figures, single hairline border) */}
        <section
          aria-label="Session summary"
          className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1E2734] rounded-xl border border-[#1E2734] bg-[#11161E]"
        >
          <div className="p-4 sm:px-6">
            <div className="text-xs font-medium text-[#8292A7]">Tracked Devices</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
              {report.summary.totalDevices}
            </div>
          </div>
          <div className="p-4 sm:px-6 border-l border-[#1E2734] lg:border-l-0">
            <div className="text-xs font-medium text-emerald-400">Healthy</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
              {healthyCount}
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs font-medium text-amber-400">Warnings / Flapping</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
              {warningCount}
            </div>
          </div>
          <div className="p-4 sm:px-6 border-l border-[#1E2734] lg:border-l-0">
            <div className="text-xs font-medium text-rose-400">Disconnected / Drops</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
              {disconnectedCount}
              <span className="ml-2 text-xs font-normal text-[#8292A7]">
                ({report.summary.totalDisconnectEvents} drops)
              </span>
            </div>
          </div>
        </section>

        {/* 60-Second Flapping / Power-Drop Analyzer Alert Banner */}
        <FlappingBanner
          alerts={flappingAlerts}
          onInspectDevice={(deviceId) => {
            setSelectedDeviceId(deviceId);
            document.getElementById('diagnostics')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />

        {/* Main Diagnostic Grid: Connected Devices + Connection Doctor */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start">
          <DeviceDashboard
            devices={devices}
            events={events}
            profiles={profiles}
            selectedDeviceId={selectedDevice?.id ?? null}
            filterType={filterType}
            searchQuery={searchQuery}
            isDemoMode={isDemoMode}
            onSelectDevice={setSelectedDeviceId}
            onFilterChange={setFilterType}
            onSearchChange={setSearchQuery}
            onEnableDemo={() => handleToggleDemoMode(true)}
            onScanUsb={() => handleScanApi('usb')}
          />

          <DiagnosticsPanel
            device={selectedDevice}
            events={events}
            profiles={profiles}
            detectedOsName={environment.osName}
            disconnectsIn60s={selectedFlapAlert?.disconnectsIn60s ?? 0}
            stabilityResult={selectedStabilityResult}
            osTelemetry={selectedOsTelemetry}
            checkedStepKeys={checkedStepKeys}
            onToggleStep={handleToggleStep}
            onResetChecklist={handleResetChecklist}
            onSaveProfile={handleSaveProfile}
            onStabilityComplete={handleStabilityComplete}
            onPrintCard={() => window.print()}
            onCopyShareLink={handleCopyShareLink}
            onSimulateFlap={selectedDevice?.isSimulated ? handleSimulateFlap : undefined}
            onSimulateReconnect={
              selectedDevice?.isSimulated ? handleSimulateReconnect : undefined
            }
          />
        </div>

        {/* Live WebSerial Baud-Rate & Handshake Terminal */}
        <SerialMonitor
          devices={devices}
          profiles={profiles}
          isDemoMode={isDemoMode}
          onScanSerial={() => handleScanApi('serial')}
          onSerialActivity={handleSerialActivity}
          onProbeComplete={handleProbeComplete}
        />

        {/* Session History & Before/After Diff */}
        <HistoryDiffPanel
          history={history}
          canCapture={Boolean(selectedDevice)}
          selectedDeviceLabel={selectedDisplayName}
          onCaptureSnapshot={handleCaptureSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onClearHistory={handleClearHistory}
        />

        {/* Real-Time Disconnect & Event Timeline */}
        <EventTimeline
          events={events}
          devices={devices}
          profiles={profiles}
          totalDisconnects={report.summary.totalDisconnectEvents}
          isDemoMode={isDemoMode}
          onClearLog={handleClearLog}
          onSimulateBurst={handleSimulateBurst}
          onSimulateBrownout={handleSimulateBrownout}
        />

        {/* Inline One-Click Export Bar */}
        <section
          aria-labelledby="export-bar-heading"
          className="rounded-xl border border-[#1E2734] bg-[#11161E] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h2 id="export-bar-heading" className="text-base font-semibold text-[#F1F5F9]">
              Shareable Support Report
            </h2>
            <p className="mt-0.5 text-xs text-[#8292A7]">
              Package {environment.browserName} · {environment.osName}, API support status, VID/PID
              entries, and disconnect timeline
              {selectedDiagnosis ? ` (selected: ${selectedDiagnosis.headline})` : ''}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleQuickCopy}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2B394D] bg-[#161D27] px-4 py-2 text-sm font-medium text-[#F1F5F9] whitespace-nowrap transition-colors hover:bg-[#1E293B]"
            >
              {quickCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Copied Report</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Copy Debug Report</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleQuickDownload}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F5F9] px-4 py-2 text-sm font-semibold text-[#090C10] whitespace-nowrap transition-colors hover:bg-white"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download JSON</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1E2734] bg-[#090C10]">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-5 py-5 text-xs text-[#8292A7] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <span>PortDoctor · Client-side hardware diagnostics</span>
            <button
              type="button"
              onClick={() => setSelfTestOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1E2734] bg-[#0C1118] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              <ShieldCheck className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Run Self-Test</span>
            </button>
          </div>
          <span className="tabular-nums">
            {environment.browserName} · {environment.osName}
            {environment.isEmbeddedIframe ? ' · Embedded preview' : ''}
          </span>
        </div>
      </footer>

      <ExportModal
        open={exportOpen}
        report={report}
        compactSummary={compactSummary}
        onCopyShareLink={handleCopyShareLink}
        onClose={() => setExportOpen(false)}
      />

      <SelfTestDrawer
        open={selfTestOpen}
        onClose={() => setSelfTestOpen(false)}
      />
    </div>

    <PrintableCard
      device={selectedDevice}
      diagnosis={selectedDiagnosis}
      chipset={selectedChipset}
      profile={selectedProfile}
      environment={environment}
      disconnectsIn60s={selectedFlapAlert?.disconnectsIn60s ?? 0}
      stabilityResult={selectedStabilityResult}
      generatedAt={new Date().toLocaleString()}
    />
    </>
  );
}
