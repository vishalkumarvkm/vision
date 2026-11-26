"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Wifi,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Volume2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Radio,
  Sliders,
  Send,
  Info,
  Power,
  Check,
  SignalHigh,
  SignalMedium,
  SignalLow,
  Signal,
  RotateCcw,
  Camera
} from "lucide-react";

interface WifiNetwork {
  ssid: string;
  signal: number; // 0 - 100%
  rssi?: number;
  security: string;
  isSecure: boolean;
  quality: "excellent" | "good" | "fair" | "weak";
}

export default function Home() {
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [selectedSsid, setSelectedSsid] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [manualSsid, setManualSsid] = useState<string>("");
  const [isManualMode, setIsManualMode] = useState<boolean>(false);

  const [serverIp, setServerIp] = useState<string>("192.168.50.185");
  const [serverPort, setServerPort] = useState<string>("8008");
  const [volume, setVolume] = useState<number>(35);

  const [activeTab, setActiveTab] = useState<"wifi" | "advanced" | "status">("wifi");
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanSource, setScanSource] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStep, setSaveStep] = useState<string>("");
  const [alert, setAlert] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const passwordSectionRef = useRef<HTMLFormElement>(null);

  // Auto-detect host IP from browser location or server network interfaces
  useEffect(() => {
    fetch("/api/host-ip")
      .then((res) => res.json())
      .then((data) => {
        if (data.ip && data.ip !== "127.0.0.1") {
          setServerIp(data.ip);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      if (host && host !== "localhost" && host !== "127.0.0.1" && host !== "192.168.4.1") {
        setServerIp(host);
      }
    }
  }, []);

  const checkServer = useCallback(async () => {
    try {
      const res = await fetch(`http://${serverIp}:${serverPort}/api/status`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        setServerOnline(true);
      } else {
        setServerOnline(false);
      }
    } catch {
      setServerOnline(false);
    }
  }, [serverIp, serverPort]);

  // Handle user clicking on a Wi-Fi card
  const selectNetwork = useCallback((network: WifiNetwork) => {
    setSelectedSsid(network.ssid);
    setIsManualMode(false);
    setAlert(null);

    // Auto-focus the password field after selection
    setTimeout(() => {
      passwordSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (network.isSecure) {
        passwordInputRef.current?.focus();
      }
    }, 100);
  }, []);

  // Perform Wi-Fi Scan using our Next.js API (or direct ESP32 if available)
  const performWifiScan = useCallback(async () => {
    setIsScanning(true);
    setAlert({ type: "info", msg: "Scanning for nearby Wi-Fi signals..." });

    try {
      const res = await fetch("/api/wifi-scan", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const found: WifiNetwork[] = data.networks || [];
        setNetworks(found);
        setScanSource(data.source === "esp32" ? "Speaker AP" : data.source === "system" ? "Live Air Scan" : "Cached");
        setIsScanning(false);
        setAlert({
          type: "success",
          msg: `Found ${found.length} Wi-Fi networks in range! Click your network below.`,
        });

        // If no network is selected yet, default to "Vishal" or the strongest network
        if (found.length > 0) {
          const preferred = found.find((n) => n.ssid.toLowerCase() === "vishal") || found[0];
          selectNetwork(preferred);
        }
        return;
      }
    } catch (err) {
      console.warn("Scan API error:", err);
    }

    // Fallback if API fails
    setTimeout(() => {
      const fallbackList: WifiNetwork[] = [
        { ssid: "Vishal", signal: 95, rssi: -42, security: "WPA2 WPA3", isSecure: true, quality: "excellent" },
        { ssid: "www.excitel.com", signal: 88, rssi: -48, security: "WPA2", isSecure: true, quality: "excellent" },
        { ssid: "Airtel_Mukta", signal: 65, rssi: -62, security: "WPA2", isSecure: true, quality: "good" },
        { ssid: "ZTE_2.4G_ueH2dr", signal: 55, rssi: -68, security: "WPA2", isSecure: true, quality: "good" },
        { ssid: "Dhananjay_4G", signal: 45, rssi: -74, security: "WPA2", isSecure: true, quality: "fair" },
      ];
      setNetworks(fallbackList);
      setIsScanning(false);
      setScanSource("Fallback");
      selectNetwork(fallbackList[0]);
    }, 800);
  }, [selectNetwork]);

  // Check relay server status
  useEffect(() => {
    checkServer();
  }, [checkServer]);

  // Initial Wi-Fi scan on page load
  useEffect(() => {
    performWifiScan();
  }, [performWifiScan]);

  // Calculate password strength
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: "Empty", color: "bg-slate-300", width: "0%" };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 1, label: "Weak", color: "bg-rose-500", width: "25%" };
    if (score === 2) return { score: 2, label: "Medium", color: "bg-amber-500", width: "50%" };
    if (score === 3) return { score: 3, label: "Good", color: "bg-blue-500", width: "75%" };
    return { score: 4, label: "Strong", color: "bg-emerald-500", width: "100%" };
  };

  const activeNetwork = networks.find((n) => n.ssid === selectedSsid);
  const activeSsid = isManualMode ? manualSsid : selectedSsid;
  const strength = getPasswordStrength(password);

  const handleSaveAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSsid.trim()) {
      setAlert({ type: "error", msg: "Please select or enter a Wi-Fi network." });
      return;
    }

    if ((activeNetwork ? activeNetwork.isSecure : true) && (!password || password.trim().length === 0)) {
      setAlert({ type: "error", msg: `Please enter the Wi-Fi password for "${activeSsid}" before connecting.` });
      passwordInputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setSaveStep("Connecting to speaker provisioning service...");

    try {
      setSaveStep("Sending Wi-Fi credentials to ESP32...");

      // 1. Send via Next.js backend (handles USB serial write or local hotspot proxy)
      const res = await fetch("/api/save-wifi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ssid: activeSsid,
          pass: password,
          server_ip: serverIp,
          server_port: serverPort,
          volume: volume,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSaveStep("Credentials applied! ESP32 speaker is restarting...");
        setTimeout(() => {
          setIsSaving(false);
          setAlert({
            type: "success",
            msg: `🎉 Success (${data.method === "usb_serial" ? "USB Direct Flash" : "Hotspot"})! Speaker is connecting to "${activeSsid}". LED will turn green once connected!`,
          });
        }, 1500);
        return;
      }

      // 2. Direct browser fetch to Setup AP if connected to Gemini-Speaker-Setup
      try {
        const directRes = await fetch("http://192.168.4.1/api/save", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            ssid: activeSsid,
            pass: password,
            server_ip: serverIp,
            server_port: serverPort,
            volume: volume.toString(),
          }).toString(),
          signal: AbortSignal.timeout(2000),
        });

        if (directRes.ok) {
          setIsSaving(false);
          setAlert({
            type: "success",
            msg: `🎉 Credentials saved via Hotspot! Speaker is connecting to "${activeSsid}".`,
          });
          return;
        }
      } catch {
        // Direct hotspot not connected
      }

      setIsSaving(false);
      setAlert({
        type: "error",
        msg: data.message || `⚠️ Could not reach speaker. Connect phone/laptop Wi-Fi to "Gemini-Speaker-Setup" and open http://192.168.4.1, OR in terminal type: WIFI:${activeSsid},${password}`,
      });
    } catch {
      setIsSaving(false);
      setAlert({
        type: "error",
        msg: `⚠️ Could not reach speaker. Connect phone or laptop to "Gemini-Speaker-Setup" and open http://192.168.4.1, OR in terminal type: WIFI:${activeSsid},${password}`,
      });
    }
  };

  const triggerReboot = async () => {
    if (!confirm("Are you sure you want to reboot the speaker?")) return;
    setAlert({ type: "info", msg: "Sending reboot command to ESP32 speaker..." });
    try {
      await fetch("http://192.168.4.1/api/restart", {
        method: "POST",
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Device restarts
    }
    setAlert({ type: "success", msg: "Reboot command sent to speaker." });
  };

  const triggerReset = async () => {
    if (!confirm("Erase saved Wi-Fi credentials and return speaker to Setup Hotspot mode?")) return;
    setAlert({ type: "info", msg: "Erasing saved Wi-Fi credentials from ESP32..." });
    try {
      await fetch("http://192.168.4.1/api/reset", {
        method: "POST",
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Expected if device restarts
    }
    setPassword("");
    setAlert({
      type: "success",
      msg: "Wi-Fi credentials erased! Speaker is rebooting into Setup Hotspot mode (Yellow LED). Enter new password to reconnect.",
    });
  };

  const handleSyncIp = async () => {
    setAlert({ type: "info", msg: `Updating backend IP (${serverIp}:${serverPort}) on speaker...` });
    try {
      const res = await fetch("/api/update-ip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ server_ip: serverIp, server_port: serverPort }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAlert({ type: "success", msg: `🎉 ${data.message}` });
        checkServer();
      } else {
        setAlert({ type: "error", msg: data.message || "Failed to update IP on speaker." });
      }
    } catch {
      setAlert({ type: "error", msg: "Network error updating IP on speaker." });
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-100 to-slate-50 flex flex-col items-center justify-center p-3 sm:p-6 text-slate-800">
      <div className="w-full max-w-xl space-y-4">
        
        {/* Brand Header */}
        <div className="text-center space-y-1.5 pt-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 text-white shadow-lg shadow-indigo-500/20 mb-1">
            <Radio className="w-6 h-6 animate-pulse" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-700 via-purple-700 to-pink-600 bg-clip-text text-transparent">
            Live Speaker Setup
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Select Wi-Fi signal, enter password & configure relay server
          </p>
        </div>

        {/* Server Status Header Pill */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-sm text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                serverOnline === true
                  ? "bg-emerald-500 shadow-[0_0_8px_#10b981]"
                  : serverOnline === false
                  ? "bg-rose-500"
                  : "bg-amber-500 animate-pulse"
              }`}
            />
            <span className="font-medium text-slate-600">
              Relay Server ({serverIp}:{serverPort}):
            </span>
          </div>
          <span
            className={`font-semibold ${
              serverOnline === true
                ? "text-emerald-600"
                : serverOnline === false
                ? "text-rose-600"
                : "text-amber-600"
            }`}
          >
            {serverOnline === true ? "Online (Gemini 3.8 Live)" : serverOnline === false ? "Offline" : "Checking..."}
          </span>
        </div>

        {/* Camera Eye Quick Launch Banner */}
        <div className="flex items-center justify-between p-3.5 bg-gradient-to-r from-cyan-50 via-sky-50 to-indigo-50 border border-cyan-200/80 rounded-2xl shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span>Vision Camera Eye</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 border border-cyan-200">Mobile &amp; Laptop</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Use your phone or laptop camera as eyes for Gemini Live
              </p>
            </div>
          </div>
          <a
            href={`http://${serverIp}:${serverPort}/camera`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all shrink-0"
          >
            Open Eye 📷
          </a>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/80 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600">
          <button
            onClick={() => setActiveTab("wifi")}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "wifi" ? "bg-white text-indigo-600 shadow-sm font-bold" : "hover:text-slate-900"
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            Wi-Fi Signals
          </button>
          <button
            onClick={() => setActiveTab("advanced")}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "advanced" ? "bg-white text-indigo-600 shadow-sm font-bold" : "hover:text-slate-900"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Audio & Server
          </button>
          <button
            onClick={() => setActiveTab("status")}
            className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "status" ? "bg-white text-indigo-600 shadow-sm font-bold" : "hover:text-slate-900"
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            Instructions
          </button>
        </div>

        {/* Global Notifications Alert Banner */}
        {alert && (
          <div
            className={`flex items-start gap-2.5 p-3 rounded-xl text-xs border transition-all ${
              alert.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : alert.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-indigo-50 border-indigo-200 text-indigo-800"
            }`}
          >
            {alert.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : alert.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            )}
            <div className="flex-1">{alert.msg}</div>
            <button
              onClick={() => setAlert(null)}
              className="text-slate-400 hover:text-slate-600 text-xs px-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* TAB 1: WI-FI SIGNALS & PASSWORD */}
        {activeTab === "wifi" && (
          <div className="space-y-4">
            
            {/* 1. Available Wi-Fi Signals List */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Wifi className="w-4 h-4 text-indigo-600" />
                    Available Wi-Fi Signals
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Click any network below to enter its password
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {scanSource && (
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-indigo-700 border border-slate-200">
                      {scanSource}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={performWifiScan}
                    disabled={isScanning}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold transition-all disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? "animate-spin" : ""}`} />
                    <span>{isScanning ? "Scanning..." : "Rescan"}</span>
                  </button>
                </div>
              </div>

              {/* Wi-Fi Signals Grid / List */}
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 select-none custom-scrollbar">
                {isScanning && networks.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <RefreshCw className="w-6 h-6 text-indigo-600 animate-spin mx-auto" />
                    <p className="text-xs text-slate-500">Scanning 2.4GHz airwaves for Wi-Fi routers...</p>
                  </div>
                ) : networks.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                    <p>No Wi-Fi signals found.</p>
                    <button
                      onClick={performWifiScan}
                      className="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs"
                    >
                      Scan Again
                    </button>
                  </div>
                ) : (
                  networks.map((net) => {
                    const isSelected = !isManualMode && selectedSsid === net.ssid;

                    // Signal color and bars
                    let signalColor = "text-emerald-600";
                    let signalBg = "bg-emerald-50 border-emerald-200";
                    if (net.signal < 25) {
                      signalColor = "text-rose-600";
                      signalBg = "bg-rose-50 border-rose-200";
                    } else if (net.signal < 50) {
                      signalColor = "text-amber-600";
                      signalBg = "bg-amber-50 border-amber-200";
                    } else if (net.signal < 75) {
                      signalColor = "text-cyan-600";
                      signalBg = "bg-cyan-50 border-cyan-200";
                    }

                    return (
                      <div
                        key={net.ssid}
                        onClick={() => selectNetwork(net)}
                        className={`group relative flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? "bg-indigo-50/90 border-indigo-500 shadow-sm ring-1 ring-indigo-500"
                            : "bg-slate-50/70 border-slate-200/90 hover:bg-slate-100 hover:border-slate-300"
                        }`}
                      >
                        {/* Left: Signal Bars + SSID */}
                        <div className="flex items-center gap-3 min-w-0">
                          {/* 4-Bar Signal Indicator */}
                          <div className={`p-2 rounded-lg border ${signalBg} ${signalColor}`}>
                            {net.signal >= 75 ? (
                              <Signal className="w-4 h-4" />
                            ) : net.signal >= 50 ? (
                              <SignalHigh className="w-4 h-4" />
                            ) : net.signal >= 25 ? (
                              <SignalMedium className="w-4 h-4" />
                            ) : (
                              <SignalLow className="w-4 h-4" />
                            )}
                          </div>

                          <div className="truncate">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm truncate ${
                                  isSelected ? "text-indigo-950 font-bold" : "text-slate-800 font-semibold"
                                }`}
                              >
                                {net.ssid}
                              </span>
                              {isSelected && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                                  <Check className="w-3 h-3" /> Selected
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                              <span>{net.signal}% signal</span>
                              <span>•</span>
                              <span>{net.quality.charAt(0).toUpperCase() + net.quality.slice(1)}</span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Security Badge */}
                        <div className="flex items-center gap-2 shrink-0">
                          {net.isSecure ? (
                            <span className="flex items-center gap-1 text-[11px] text-slate-600 bg-white px-2 py-1 rounded-md border border-slate-200 shadow-xs">
                              <Lock className="w-3 h-3 text-slate-500" />
                              <span className="hidden sm:inline">{net.security.split(" ")[0]}</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-200 font-medium">
                              <Unlock className="w-3 h-3 text-emerald-600" />
                              Open
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bottom Option: Manual / Hidden SSID */}
              <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setIsManualMode(!isManualMode);
                    if (!isManualMode) {
                      setSelectedSsid("");
                    }
                  }}
                  className="text-slate-500 hover:text-indigo-600 transition-colors flex items-center gap-1 font-medium"
                >
                  <span>{isManualMode ? "← Choose from scanned signals" : "Can't see your network? Enter manually →"}</span>
                </button>
                <span className="text-[11px] text-slate-400">2.4GHz Only</span>
              </div>
            </div>

            {/* 2. Password Entry & Connection Form */}
            <form
              ref={passwordSectionRef}
              onSubmit={handleSaveAndConnect}
              className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-4 shadow-sm"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  {isManualMode ? "Configure Custom Wi-Fi Network" : "Enter Password for Selected Network"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isManualMode
                    ? "Enter SSID name and password for hidden or custom network"
                    : `Provide security password to connect the speaker to "${activeSsid || "your network"}"`}
                </p>
              </div>

              {/* Manual SSID Input (if enabled) */}
              {isManualMode && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Wi-Fi Network Name (SSID)</label>
                  <input
                    type="text"
                    value={manualSsid}
                    onChange={(e) => setManualSsid(e.target.value)}
                    placeholder="Enter Wi-Fi name (e.g. MyHomeWifi)"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl text-slate-900 text-sm outline-none transition-colors"
                    required
                  />
                </div>
              )}

              {/* Selected Network Summary Box (if in signal-picker mode) */}
              {!isManualMode && selectedSsid && (
                <div className="flex items-center justify-between p-2.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs">
                  <div className="flex items-center gap-2">
                    <Wifi className="w-4 h-4 text-indigo-600" />
                    <span className="text-slate-600">Target Wi-Fi:</span>
                    <span className="font-bold text-indigo-950">{selectedSsid}</span>
                  </div>
                  {activeNetwork && (
                    <span className="text-[11px] text-slate-500 font-medium">
                      {activeNetwork.signal}% signal ({activeNetwork.isSecure ? "Encrypted" : "Open"})
                    </span>
                  )}
                </div>
              )}

              {/* Password Input Field */}
              {(!activeNetwork || activeNetwork.isSecure || isManualMode) ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Wi-Fi Password {activeSsid ? `for ${activeSsid}` : ""}
                    </label>
                    <span className="text-[10px] text-slate-500">8+ chars recommended</span>
                  </div>

                  <div className="relative">
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter Wi-Fi Password"
                      className="w-full pl-3.5 pr-11 py-2.5 bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl text-slate-900 text-sm outline-none transition-colors"
                      required={activeNetwork ? activeNetwork.isSecure : true}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Password Strength Indicator */}
                  {password.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-500">Password Strength:</span>
                        <span className="font-semibold text-slate-700">{strength.label}</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${strength.color} transition-all duration-300`}
                          style={{ width: strength.width }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <Unlock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>This network is open. No password is required to connect.</span>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSaving || !activeSsid}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-sm shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{saveStep || "Saving to speaker..."}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Connect Speaker to &quot;{activeSsid || "Selected Wi-Fi"}&quot;</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] text-center text-slate-400">
                Credentials are written to ESP32-S3 onboard NVS flash memory.
              </p>
            </form>
          </div>
        )}

        {/* TAB 2: ADVANCED (AUDIO & SERVER CONFIG) */}
        {activeTab === "advanced" && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                Relay Server & Audio Tuning
              </h2>
              <p className="text-[11px] text-slate-500">
                Point your speaker to your laptop running the Gemini Live server
              </p>
            </div>

            <div className="space-y-3">
              {/* Laptop Relay Server IP */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                  <span>Laptop IP Address (Relay Host)</span>
                  <button
                    type="button"
                    onClick={checkServer}
                    className="text-[11px] text-indigo-600 font-semibold hover:underline"
                  >
                    Test Ping
                  </button>
                </label>
                <input
                  type="text"
                  value={serverIp}
                  onChange={(e) => setServerIp(e.target.value)}
                  placeholder="e.g. 192.168.50.185"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl text-slate-900 text-sm outline-none transition-colors"
                />
              </div>

              {/* Server Port */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Server Port</label>
                <input
                  type="text"
                  value={serverPort}
                  onChange={(e) => setServerPort(e.target.value)}
                  placeholder="8008"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl text-slate-900 text-sm outline-none transition-colors"
                />
              </div>

              {/* Speaker Volume Slider */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-indigo-600" />
                    Speaker Playback Volume
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                    {volume}%
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="80"
                  value={volume}
                  onChange={(e) => setVolume(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>10% (Quiet)</span>
                  <span>35% (Recommended)</span>
                  <span>80% (Maximum)</span>
                </div>
              </div>

              {/* Apply & Restart Device */}
              <div className="pt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={handleSyncIp}
                  className="py-2.5 px-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs flex items-center justify-center gap-1 transition-all shadow-sm"
                  title="Push laptop IP to speaker"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Push IP
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndConnect}
                  disabled={isSaving}
                  className="py-2.5 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1 transition-all shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Save Audio
                </button>
                <button
                  type="button"
                  onClick={triggerReboot}
                  className="py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1 transition-all"
                >
                  <Power className="w-3.5 h-3.5 text-rose-500" />
                  Reboot
                </button>
                <button
                  type="button"
                  onClick={triggerReset}
                  className="py-2.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold text-xs flex items-center justify-center gap-1 transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  Reset Wi-Fi
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: INSTRUCTIONS & ARCHITECTURE */}
        {activeTab === "status" && (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm text-xs text-slate-700">
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Info className="w-4 h-4 text-indigo-600" />
              How the Smart Speaker Connects
            </h2>

            <div className="space-y-2.5 leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="font-bold text-indigo-700">1. On-Demand Hotspot (SoftAP)</span>
                <p className="text-slate-600">
                  When not yet configured or disconnected, the ESP32 creates an access point named{" "}
                  <code className="text-indigo-600 font-mono bg-indigo-50 px-1 py-0.5 rounded">Gemini-Speaker-Setup</code>. Connect to it to load{" "}
                  <code className="text-indigo-600 font-mono bg-indigo-50 px-1 py-0.5 rounded">http://192.168.4.1</code>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="font-bold text-purple-700">2. NVS Flash Persistence</span>
                <p className="text-slate-600">
                  When you submit your Wi-Fi credentials in this app, they are permanently written to Non-Volatile Storage (NVS). You do not need to reflash firmware when moving networks.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="font-bold text-pink-700">3. Full-Duplex Gemini 3.8 Live API</span>
                <p className="text-slate-600">
                  Once connected to Wi-Fi, the ESP32 streams 16kHz mono audio directly over WebSocket to your laptop server at <code className="text-pink-600 font-mono bg-pink-50 px-1 py-0.5 rounded">ws://{serverIp}:{serverPort}/ws/audio</code>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="font-bold text-emerald-700">4. LED Status Indicator</span>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  <li><strong className="text-amber-600">Yellow:</strong> Hotspot Setup Mode / Connecting to Wi-Fi</li>
                  <li><strong className="text-blue-600">Blue:</strong> Wi-Fi connected, connecting to Gemini Live</li>
                  <li><strong className="text-emerald-600">Green:</strong> Connected &amp; ready for conversation!</li>
                  <li><strong className="text-rose-600">Red:</strong> Network or microphone/speaker error</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-[11px] text-slate-400 pt-1">
          Powered by ESP32-S3 &bull; Gemini 3.8 Live API &bull; ES7210 / ES8311
        </p>

      </div>
    </main>
  );
}
