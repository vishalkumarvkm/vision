import { NextResponse } from "next/server";
import fs from "fs";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ssid, pass, server_ip, server_port, volume } = body;

    if (!ssid || typeof ssid !== "string") {
      return NextResponse.json({ success: false, error: "SSID is required" }, { status: 400 });
    }

    const wifiPass = typeof pass === "string" ? pass : "";
    const ip = server_ip || "192.168.50.185";
    const port = server_port || "8008";
    const vol = volume || 35;

    // 1. Try sending via direct HTTP to ESP32 Setup AP (http://192.168.4.1/api/save)
    try {
      const payload = new URLSearchParams({
        ssid,
        pass: wifiPass,
        server_ip: ip,
        server_port: port.toString(),
        volume: vol.toString(),
      }).toString();

      const res = await fetch("http://192.168.4.1/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: payload,
        signal: AbortSignal.timeout(1800),
      });

      if (res.ok) {
        return NextResponse.json({
          success: true,
          method: "http_hotspot",
          message: `Wi-Fi credentials for "${ssid}" sent directly to ESP32 over Setup AP!`,
        });
      }
    } catch {
      // Not connected to 192.168.4.1, try USB Serial
    }

    // 2. Try sending directly over USB Serial (/dev/ttyACM0 or /dev/ttyUSB0)
    const serialPorts = ["/dev/ttyACM0", "/dev/ttyUSB0", "/dev/ttyACM1"];
    for (const portPath of serialPorts) {
      if (fs.existsSync(portPath)) {
        try {
          const command = `\nWIFI:${ssid},${wifiPass}\n`;
          try {
            fs.writeFileSync(portPath, command);
          } catch {
            await execAsync(`printf "\\nWIFI:%s,%s\\n" "${ssid}" "${wifiPass}" > ${portPath}`, { timeout: 2000 });
          }

          return NextResponse.json({
            success: true,
            method: "usb_serial",
            message: `Wi-Fi credentials for "${ssid}" flashed directly to ESP32 via ${portPath}! Speaker is connecting...`,
          });
        } catch (serialErr) {
          console.warn(`Failed writing to ${portPath}:`, serialErr);
        }
      }
    }

    // 3. Fallback instructions if neither is reachable
    return NextResponse.json({
      success: false,
      error: "unreachable",
      message: `Could not reach speaker at http://192.168.4.1 or USB port. Please connect your phone/laptop Wi-Fi to "Gemini-Speaker-Setup" and open http://192.168.4.1 to complete setup.`,
    }, { status: 503 });

  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}
