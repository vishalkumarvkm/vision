import { NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface WifiNetworkResult {
  ssid: string;
  signal: number; // 0 to 100%
  rssi?: number;   // dBm if available
  security: string;
  isSecure: boolean;
  quality: "excellent" | "good" | "fair" | "weak";
}

function getQuality(signal: number): "excellent" | "good" | "fair" | "weak" {
  if (signal >= 75) return "excellent";
  if (signal >= 50) return "good";
  if (signal >= 25) return "fair";
  return "weak";
}

interface EspApRecord {
  ssid?: string;
  rssi?: number;
  secure?: boolean;
}

export async function GET() {
  // 1. Try querying the ESP32 directly if reachable on http://192.168.4.1/api/scan
  try {
    const espRes = await fetch("http://192.168.4.1/api/scan", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (espRes.ok) {
      const data = await espRes.json();
      if (Array.isArray(data) && data.length > 0) {
        const networks: WifiNetworkResult[] = (data as EspApRecord[]).map((ap) => {
          const rssi = typeof ap.rssi === "number" ? ap.rssi : -60;
          // Map dBm (-100 to -40) to 0-100%
          const signal = Math.min(100, Math.max(5, Math.round(2 * (rssi + 100))));
          return {
            ssid: ap.ssid || "",
            signal,
            rssi,
            security: ap.secure ? "WPA2/WPA3" : "Open",
            isSecure: Boolean(ap.secure),
            quality: getQuality(signal),
          };
        });

        // Deduplicate & sort
        const dedupMap = new Map<string, WifiNetworkResult>();
        for (const net of networks) {
          if (!net.ssid || net.ssid.trim() === "") continue;
          if (!dedupMap.has(net.ssid) || (dedupMap.get(net.ssid)!.signal < net.signal)) {
            dedupMap.set(net.ssid, net);
          }
        }
        return NextResponse.json({
          source: "esp32",
          networks: Array.from(dedupMap.values()).sort((a, b) => b.signal - a.signal),
        });
      }
    }
  } catch {
    // ESP32 not currently on AP mode or not at 192.168.4.1, proceed to system scan
  }

  // 2. Perform local host Wi-Fi scan via Linux nmcli if available
  try {
    let stdout = "";
    try {
      // First try instant cached scan (0.05s)
      const res = await execAsync("nmcli -t -f SSID,SIGNAL,SECURITY dev wifi list --rescan no", { timeout: 2500 });
      stdout = res.stdout;
    } catch {
      // Fallback to active scan with 6s timeout
      const res = await execAsync("nmcli -t -f SSID,SIGNAL,SECURITY dev wifi list", { timeout: 6000 });
      stdout = res.stdout;
    }
    const dedupMap = new Map<string, WifiNetworkResult>();

    const lines = stdout.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      // Split on unescaped colons
      const parts = line.split(/(?<!\\):/);
      if (parts.length < 2) continue;
      const rawSsid = parts[0].replace(/\\:/g, ":").trim();
      if (!rawSsid || rawSsid === "--") continue;

      const signal = parseInt(parts[1], 10) || 10;
      const security = (parts[2] || "").trim();
      const isSecure = !security.toLowerCase().includes("none") && security.length > 0;

      if (!dedupMap.has(rawSsid) || dedupMap.get(rawSsid)!.signal < signal) {
        dedupMap.set(rawSsid, {
          ssid: rawSsid,
          signal,
          rssi: Math.round((signal / 2) - 100),
          security: security || "Open",
          isSecure,
          quality: getQuality(signal),
        });
      }
    }

    const networks = Array.from(dedupMap.values()).sort((a, b) => b.signal - a.signal);
    if (networks.length > 0) {
      return NextResponse.json({
        source: "system",
        networks,
      });
    }
  } catch (err) {
    console.warn("nmcli scan failed:", err);
  }

  // 3. Fallback list if scan fails or machine has no wireless card
  const fallbackList: WifiNetworkResult[] = [
    { ssid: "Vishal", signal: 95, rssi: -42, security: "WPA2 WPA3", isSecure: true, quality: "excellent" },
    { ssid: "www.excitel.com", signal: 88, rssi: -48, security: "WPA2", isSecure: true, quality: "excellent" },
    { ssid: "Airtel_Mukta", signal: 65, rssi: -62, security: "WPA2", isSecure: true, quality: "good" },
    { ssid: "ZTE_2.4G_ueH2dr", signal: 55, rssi: -68, security: "WPA2", isSecure: true, quality: "good" },
    { ssid: "Dhananjay_4G", signal: 45, rssi: -74, security: "WPA2", isSecure: true, quality: "fair" },
    { ssid: "Guest_WiFi_Open", signal: 35, rssi: -80, security: "Open", isSecure: false, quality: "fair" },
  ];

  return NextResponse.json({
    source: "fallback",
    networks: fallbackList,
  });
}
