export interface UsbChipsetLookup {
  vendorId: string;
  productId?: string;
  vendorName: string;
  chipsetName: string;
  category: string;
  driverQuirk: string;
  osNotes: {
    windows: string;
    macos: string;
    linux: string;
  };
  matchKind: 'exact' | 'vendor';
  referenceUrl: string;
  searchQuery: string;
}

interface VendorRecord {
  vendorName: string;
  category: string;
  defaultQuirk: string;
  osNotes: {
    windows: string;
    macos: string;
    linux: string;
  };
  products: Record<
    string,
    {
      chipsetName: string;
      category?: string;
      driverQuirk?: string;
      osNotes?: Partial<{
        windows: string;
        macos: string;
        linux: string;
      }>;
    }
  >;
}

const USB_VENDOR_DB: Record<string, VendorRecord> = {
  '1A86': {
    vendorName: 'QinHeng Electronics (WCH)',
    category: 'USB-to-Serial Bridge',
    defaultQuirk: 'Windows Update may override the CH340/CH341 driver with an older or incompatible version.',
    osNotes: {
      windows: 'Pin the official WCH CH341SER driver if Windows Update breaks serial communication.',
      macos: 'Built-in AppleUSBCHCOM works on modern macOS; avoid stacking legacy third-party kexts.',
      linux: 'Supported by ch341 kernel module; add your user to the dialout group (or uucp on Arch).',
    },
    products: {
      '7523': {
        chipsetName: 'CH340 Serial Adapter',
        driverQuirk:
          'Windows Update may override CH340 driver (Error 10 or silent timeouts); clone boards are also sensitive to loose cables.',
      },
      '55D4': {
        chipsetName: 'CH9102 USB-to-UART',
        driverQuirk:
          'Uses a newer WCH driver than CH340; stale CH340 drivers on macOS/Windows can fail to open the port.',
      },
    },
  },
  '10C4': {
    vendorName: 'Silicon Labs',
    category: 'USB-to-UART Bridge',
    defaultQuirk: 'Unpowered USB hubs and sleep transitions can drop CP210x COM ports until replugged.',
    osNotes: {
      windows: 'Install Silicon Labs CP210x VCP driver if Device Manager shows an unknown UART device.',
      macos: 'Check /dev/cu.SLAB_USBtoUART or /dev/cu.usbserial-* after installing the VCP driver.',
      linux: 'Handled by cp210x kernel module; remove brltty if it hijacks the ttyUSB port.',
    },
    products: {
      EA60: {
        chipsetName: 'CP2102 / CP210x UART Bridge',
        driverQuirk:
          'On Linux, the brltty accessibility daemon frequently claims CP210x/CH340 ports and causes instant disconnects.',
      },
      EA70: {
        chipsetName: 'CP2105 Dual UART Bridge',
        driverQuirk: 'Exposes two virtual COM ports — ensure your tool targets the enhanced interface.',
      },
    },
  },
  '0403': {
    vendorName: 'FTDI',
    category: 'USB Serial / JTAG Interface',
    defaultQuirk: 'Windows selective suspend and counterfeit FT232R chips can trigger rapid drops or locked drivers.',
    osNotes: {
      windows: 'Disable "Allow the computer to turn off this device" under USB Root Hub Power Management.',
      macos: 'Disable Apple FTDI kext conflict only if using D2XX direct libraries; VCP works natively.',
      linux: 'Supported by ftdi_sio; add udev rules if non-root tools need stable /dev/ttyUSB* permissions.',
    },
    products: {
      '6001': {
        chipsetName: 'FT232R USB UART',
        driverQuirk:
          'Legacy Windows drivers block certain counterfeit FT232R chips with "NON GENUINE DEVICE FOUND" text output.',
      },
      '6010': {
        chipsetName: 'FT2232D/H Dual Channel',
        driverQuirk:
          'Channel A is often bound to WinUSB/JTAG while Channel B acts as UART — avoid overwriting both interfaces.',
      },
      '6015': {
        chipsetName: 'FT231X Full Speed UART',
        driverQuirk: 'Low-latency serial bridge; increase USB latency timer if high-baud framing errors occur.',
      },
    },
  },
  '2341': {
    vendorName: 'Arduino LLC',
    category: 'Microcontroller Dev Board',
    defaultQuirk: 'Entering bootloader mode briefly disconnects the USB device and re-enumerates with a new PID/COM port.',
    osNotes: {
      windows: 'If port vanishes during upload, tap Reset twice quickly and check the bootloader COM port.',
      macos: 'Shows up as /dev/cu.usbmodem* — avoid USB-C charging-only leads that supply 5V without data.',
      linux: 'Grant dialout membership and add Arduino udev rules (0666) to avoid permission denied errors.',
    },
    products: {
      '0043': { chipsetName: 'Arduino Uno R3' },
      '0001': { chipsetName: 'Arduino Uno (Rev1/Rev2)' },
      '0042': { chipsetName: 'Arduino Mega 2560 R3' },
      '8036': {
        chipsetName: 'Arduino Leonardo (CDC)',
        driverQuirk: 'Native USB CDC drops during sketch reset; host tools must re-scan after flashing.',
      },
    },
  },
  '0483': {
    vendorName: 'STMicroelectronics',
    category: 'MCU / ST-Link Debugger',
    defaultQuirk: 'WebUSB/DFU requires WinUSB on Windows, while STM32CubeIDE may exclusively lock the ST-Link interface.',
    osNotes: {
      windows: 'Use ST-Link driver package or Zadig (WinUSB) for DFU/WebUSB — do not leave both competing.',
      macos: 'Native USB CDC works without extra kexts; close OpenOCD or STM32CubeProgrammer if busy.',
      linux: 'Install stlink udev rules so non-root WebUSB/OpenOCD access succeeds without sudo.',
    },
    products: {
      '3748': { chipsetName: 'ST-Link/V2 Debugger' },
      '374B': { chipsetName: 'ST-Link/V2-1 (Nucleo)' },
      '5740': { chipsetName: 'STM32 Virtual COM Port' },
      DF11: {
        chipsetName: 'STM32 DFU Bootloader',
        driverQuirk: 'Windows commonly binds the wrong STM32 bootloader driver until WinUSB is installed.',
      },
    },
  },
  '2E8A': {
    vendorName: 'Raspberry Pi',
    category: 'RP2040 / Pico Microcontroller',
    defaultQuirk: 'Switches PID between BOOTSEL mass storage (0003) and MicroPython/CDC serial (0005/000A) on reboot.',
    osNotes: {
      windows: 'First-time BOOTSEL mount appears as RPI-RP2 drive; WinUSB is needed only for picotool/WebUSB.',
      macos: 'CDC serial mounts at /dev/cu.usbmodem*; holding BOOTSEL while plugging resets to mass storage.',
      linux: 'Add udev rules for vendor 2e8a and join dialout so picotool and serial consoles work without sudo.',
    },
    products: {
      '0003': { chipsetName: 'RP2040 BOOTSEL Mass Storage' },
      '0005': { chipsetName: 'Pico MicroPython Serial' },
      '000A': { chipsetName: 'Pico SDK USB CDC' },
    },
  },
  '18D1': {
    vendorName: 'Google',
    category: 'Android / ADB / Fastboot',
    defaultQuirk: 'Windows often requires Google USB Driver for Fastboot/ADB, and charge-only cables hide the phone completely.',
    osNotes: {
      windows: 'Install Google USB Driver via Device Manager if ADB/Fastboot shows a yellow exclamation icon.',
      macos: 'Close Android Studio or existing adb server (`adb kill-server`) before opening via WebUSB.',
      linux: 'Install android-udev rules and confirm USB debugging authorization prompt is accepted on-device.',
    },
    products: {
      '4EE7': { chipsetName: 'Android ADB Interface' },
      D00D: { chipsetName: 'Android Fastboot Bootloader' },
      '4EE1': { chipsetName: 'Pixel / Android MTP' },
    },
  },
  '05AC': {
    vendorName: 'Apple',
    category: 'Apple Hardware / iOS / USB-C',
    defaultQuirk: 'Apple mobile devices require unlocking and tapping "Trust This Computer" before data interfaces expose.',
    osNotes: {
      windows: 'Install Apple Mobile Device Support (via Apple Devices app) if Windows drops iOS connections.',
      macos: 'Native AppleUSB stack handles enumeration; swap worn Lightning/USB-C cables if re-prompting repeats.',
      linux: 'Install usbmuxd and libimobiledevice for reliable pairing and tethering.',
    },
    products: {
      '12A8': { chipsetName: 'iPhone USB Data Interface' },
      '12AB': { chipsetName: 'iPad USB Data Interface' },
    },
  },
  '04E8': {
    vendorName: 'Samsung',
    category: 'Android / Galaxy / USB Storage',
    defaultQuirk: 'Samsung MTP/ADB drops frequently on loose USB-C cables or when phone USB mode defaults to "Charging only".',
    osNotes: {
      windows: 'Install Samsung Android USB Driver if Odin/ADB cannot claim the device.',
      macos: 'Quit Android File Transfer / Smart Switch so they do not hold exclusive USB access.',
      linux: 'Add udev rule for vendor 04e8 and toggle phone USB preference to File Transfer or Debugging.',
    },
    products: {
      '6860': { chipsetName: 'Samsung Galaxy MTP + ADB' },
      '685D': { chipsetName: 'Samsung Download / Odin Mode' },
    },
  },
  '303A': {
    vendorName: 'Espressif Systems',
    category: 'ESP32 USB-JTAG / Serial',
    defaultQuirk: 'Native USB CDC/JTAG ports reset on every flash cycle — rapid unplug sounds during upload are normal.',
    osNotes: {
      windows: 'If flashing stalls, hold BOOT, tap EN/RST, and release BOOT to enter download mode.',
      macos: 'Check /dev/cu.usbmodem* for native USB-JTAG devices.',
      linux: 'Add udev rules for 303a and join dialout; ModemManager can briefly probe and glitch ESP32 ports.',
    },
    products: {
      '1001': { chipsetName: 'ESP32-S3/C3 USB JTAG/Serial' },
    },
  },
  '0C2E': {
    vendorName: 'Honeywell',
    category: 'Barcode Scanner / Industrial HID',
    defaultQuirk: 'Can run in USB HID Keyboard or HID POS mode — vendor utilities may lock the HID report descriptor.',
    osNotes: {
      windows: 'Close Honeywell EZConfig or POS middleware if WebHID fails to claim the scanner.',
      macos: 'macOS Keyboard Setup Assistant may pop up if scanner enumerates as a generic keyboard.',
      linux: 'Add a udev hidraw rule with MODE="0666" for vendor 0c2e so browser WebHID can open it.',
    },
    products: {
      '0907': { chipsetName: 'Voyager 1470g HID Scanner' },
    },
  },
  '0925': {
    vendorName: 'Saleae / Lakeview Research',
    category: 'Logic Analyzer / Test Gear',
    defaultQuirk: 'High-speed USB 3.0 capture draws substantial current — passive hubs routinely cause brownout disconnects.',
    osNotes: {
      windows: 'Connect directly to a motherboard USB 3.0 port and disable USB selective suspend.',
      macos: 'Bypass monitor pass-through docks when running high sample-rate captures.',
      linux: 'Install Logic udev rules so non-root users can open the analyzer cleanly.',
    },
    products: {
      '3881': {
        chipsetName: 'Logic Pro 8 / USB Analyzer',
        driverQuirk:
          'Peak current during 8-channel capture exceeds many passive hub budgets, causing sudden bus resets.',
      },
    },
  },
};

function normalizeHexPart(value?: number): string | null {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) return null;
  return value.toString(16).toUpperCase().padStart(4, '0');
}

export function lookupUsbChipset(
  vendorId?: number,
  productId?: number,
): UsbChipsetLookup | null {
  const vid = normalizeHexPart(vendorId);
  if (!vid) return null;

  const pid = normalizeHexPart(productId);
  const vendor = USB_VENDOR_DB[vid];
  const vidPidText = pid ? `${vid}:${pid}` : vid;

  if (!vendor) {
    return null;
  }

  const product = pid ? vendor.products[pid] : undefined;
  const searchQuery = encodeURIComponent(
    `${vidPidText} ${product?.chipsetName ?? vendor.vendorName} driver`,
  );
  const referenceUrl = pid
    ? `https://devicehunt.com/view/type/usb/vendor/${vid}/device/${pid}`
    : `https://devicehunt.com/view/type/usb/vendor/${vid}`;

  if (product) {
    return {
      vendorId: vid,
      productId: pid ?? undefined,
      vendorName: vendor.vendorName,
      chipsetName: product.chipsetName,
      category: product.category ?? vendor.category,
      driverQuirk: product.driverQuirk ?? vendor.defaultQuirk,
      osNotes: {
        windows: product.osNotes?.windows ?? vendor.osNotes.windows,
        macos: product.osNotes?.macos ?? vendor.osNotes.macos,
        linux: product.osNotes?.linux ?? vendor.osNotes.linux,
      },
      matchKind: 'exact',
      referenceUrl,
      searchQuery: `https://www.google.com/search?q=${searchQuery}`,
    };
  }

  return {
    vendorId: vid,
    productId: pid ?? undefined,
    vendorName: vendor.vendorName,
    chipsetName: `${vendor.vendorName} (${vendor.category})`,
    category: vendor.category,
    driverQuirk: vendor.defaultQuirk,
    osNotes: vendor.osNotes,
    matchKind: 'vendor',
    referenceUrl,
    searchQuery: `https://www.google.com/search?q=${searchQuery}`,
  };
}

export function getOsQuickFixCommands(params: {
  vendorId?: number;
  productId?: number;
  transport: 'usb' | 'serial' | 'hid' | 'bluetooth';
}): Record<'windows' | 'macos' | 'linux', Array<{ label: string; command: string; note: string }>> {
  if (params.transport === 'bluetooth') {
    return {
      windows: [
        {
          label: 'Inspect Bluetooth radio & paired LE devices (PowerShell)',
          command: 'Get-PnpDevice -Class Bluetooth -PresentOnly | Format-Table Status, FriendlyName, InstanceId -AutoSize',
          note: 'Confirm your Bluetooth adapter shows Status OK. Disable "Allow the computer to turn off this device to save power" in Device Manager if BLE drops.',
        },
        {
          label: 'Restart Bluetooth Support Service (PowerShell Admin)',
          command: 'Restart-Service bthserv -Force',
          note: 'Clears stuck Windows GATT connections without rebooting.',
        },
      ],
      macos: [
        {
          label: 'Inspect Bluetooth controller & connected peripherals',
          command: 'system_profiler SPBluetoothDataType | head -n 60',
          note: 'Verify Bluetooth is powered on and your browser has Bluetooth permission in System Settings > Privacy & Security.',
        },
        {
          label: 'Check BLE daemon health',
          command: 'sudo pkill bluetoothd',
          note: 'macOS restarts bluetoothd automatically to clear wedged GATT handles.',
        },
      ],
      linux: [
        {
          label: 'Inspect Bluetooth adapter & BLE scan',
          command: 'bluetoothctl show && bluetoothctl devices Connected',
          note: 'Confirm "Powered: yes" and enable chrome://flags/#enable-experimental-web-platform-features if Web Bluetooth is hidden.',
        },
        {
          label: 'Restart BlueZ service',
          command: 'sudo systemctl restart bluetooth',
          note: 'Helpful after repeated GATT disconnects or stale cached services.',
        },
      ],
    };
  }

  const vid = normalizeHexPart(params.vendorId);
  const pid = normalizeHexPart(params.productId);
  const vidFilter = vid ? `VID_${vid}` : 'USB';
  const vidPidLinux = vid && pid ? `${vid}:${pid}`.toLowerCase() : vid ? `${vid.toLowerCase()}:` : '';

  return {
    windows: [
      {
        label: 'Inspect device & driver status (PowerShell)',
        command: `Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match '${vidFilter}' } | Format-Table Status, Class, FriendlyName -AutoSize`,
        note: 'Verify Status shows OK. If Error or Unknown, reinstall the vendor driver or open Device Manager (devmgmt.msc).',
      },
      {
        label: 'Disable USB Selective Suspend (PowerShell Admin)',
        command: 'powercfg /SETACVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0 && powercfg /SETACTIVE SCHEME_CURRENT',
        note: 'Stops Windows from putting idle USB hubs and serial bridges to sleep while plugged in.',
      },
    ],
    macos: [
      {
        label: params.transport === 'serial' ? 'List active serial ports' : 'Inspect USB bus tree',
        command:
          params.transport === 'serial'
            ? 'ls -la /dev/cu.* && system_profiler SPUSBDataType'
            : 'system_profiler SPUSBDataType | head -n 60',
        note: 'Confirm your device appears in the USB tree and no background app is holding the /dev/cu.* port open.',
      },
      {
        label: 'Check power & enumeration details',
        command: vid ? `ioreg -p IOUSB -w0 -l | grep -i -C 6 "${vendorDecHint(params.vendorId)}"` : 'ioreg -p IOUSB -w0 -l | grep -E "USB Product Name|idVendor|idProduct"',
        note: 'If the device never appears when plugged in, swap to a verified data cable (not charge-only).',
      },
    ],
    linux: [
      {
        label: 'Check USB enumeration & kernel drops',
        command: `${vidPidLinux ? `lsusb -d ${vidPidLinux}` : 'lsusb'} && dmesg | grep -iE "usb|tty|disconnect|reset" | tail -n 20`,
        note: 'Repeated "reset" or "over-current" lines point to a faulty cable or underpowered USB hub.',
      },
      {
        label: 'Grant serial/udev permissions',
        command: 'sudo usermod -aG dialout $USER && sudo udevadm control --reload-rules && sudo udevadm trigger',
        note: 'Log out and back in after joining dialout (or uucp on Arch). On Ubuntu, stop brltty if it steals CH340/CP210x ports.',
      },
    ],
  };
}

function vendorDecHint(vendorId?: number): string {
  if (typeof vendorId !== 'number' || Number.isNaN(vendorId)) return 'idVendor';
  return `${vendorId}`;
}
