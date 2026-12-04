import { NextResponse } from "next/server";
import os from "os";

export async function GET() {
  try {
    const interfaces = os.networkInterfaces();
    let hostIp = "127.0.0.1";

    // 1. Prefer Wi-Fi or primary physical network interfaces (wlp, wlan, eth, en)
    for (const name of Object.keys(interfaces)) {
      if (name.startsWith("w") || name.startsWith("e") || name.startsWith("en")) {
        for (const iface of interfaces[name] || []) {
          if (iface.family === "IPv4" && !iface.internal) {
            hostIp = iface.address;
            break;
          }
        }
      }
      if (hostIp !== "127.0.0.1") break;
    }

    // 2. Fallback to any non-internal IPv4 (skip virtual bridges)
    if (hostIp === "127.0.0.1") {
      for (const name of Object.keys(interfaces)) {
        if (!name.includes("virbr") && !name.includes("docker") && !name.includes("veth")) {
          for (const iface of interfaces[name] || []) {
            if (iface.family === "IPv4" && !iface.internal) {
              hostIp = iface.address;
              break;
            }
          }
        }
        if (hostIp !== "127.0.0.1") break;
      }
    }

    return NextResponse.json({
      success: true,
      ip: hostIp,
      port: "8008",
      detected_interface: hostIp !== "127.0.0.1",
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: errorMsg, ip: "189.72.190.131" }, { status: 500 });
  }
}
