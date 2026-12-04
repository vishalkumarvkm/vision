import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const server_ip = body.server_ip || "hardware.pravakta.ai";
    const server_port = (body.server_port || "443").toString();
    const volume = body.volume !== undefined ? body.volume.toString() : undefined;

    // Candidate speaker endpoints
    const candidateIps = [
      "192.168.50.221",
      "10.109.28.48",
      "192.168.4.1",
      body.speaker_ip,
    ].filter(Boolean);

    let updated = false;
    let targetIp = "";

    for (const ip of candidateIps) {
      try {
        const params: Record<string, string> = {
          server_ip,
          server_port,
        };
        if (volume !== undefined) {
          params.volume = volume;
        }
        const payload = new URLSearchParams(params).toString();

        const res = await fetch(`http://${ip}/api/save`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: payload,
          signal: AbortSignal.timeout(2000),
        });

        if (res.ok) {
          updated = true;
          targetIp = ip;
          break;
        }
      } catch {
        // Continue to next candidate
      }
    }

    if (updated) {
      return NextResponse.json({
        success: true,
        message: `Successfully updated backend IP to ${server_ip}:${server_port} on speaker (${targetIp})!`,
        speaker_ip: targetIp,
        server_ip,
      });
    }

    return NextResponse.json({
      success: false,
      message: `Could not reach speaker at known IPs (${candidateIps.join(", ")}). Ensure speaker is powered on and connected to Wi-Fi.`,
      server_ip,
    }, { status: 503 });

  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}
