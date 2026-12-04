"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Camera,
  Video,
  VideoOff,
  SwitchCamera,
  Pause,
  Play,
  Sliders,
  X,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertCircle,
  Info
} from "lucide-react";
import {
  AgentFace,
  AgentExpression,
  detectExpression,
  EXPRESSION_META
} from "@/components/AgentFace";

interface ServerStatus {
  model?: string;
  voice?: string;
  connected_speakers?: number;
  connected_cameras?: number;
  agent_mode?: "vision" | "voice";
}

interface TranscriptItem {
  role: "user" | "gemini";
  text: string;
  time?: string;
}

const DEFAULT_PUBLIC_BACKEND = "https://hardware.pravakta.ai";
const DEFAULT_LOCAL_BACKEND = "https://hardware.pravakta.ai";

function normalizeBackendUrls(raw: string) {
  let cleaned = (raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) {
    cleaned = DEFAULT_PUBLIC_BACKEND;
  }
  if (!/^https?:\/\//i.test(cleaned)) {
    const isRawIp = /^(\d{1,3}\.){3}\d{1,3}(:\d+)?$/i.test(cleaned) || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned);
    cleaned = `${isRawIp ? "http" : "https"}://${cleaned}`;
  }
  const wsBase = cleaned.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
  return {
    httpBase: cleaned,
    wsCameraUrl: `${wsBase}/ws/camera`,
  };
}

export default function Home() {
  const [backendUrl, setBackendUrl] = useState<string>(DEFAULT_PUBLIC_BACKEND);
  const [volume, setVolume] = useState<number>(35);

  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [alert, setAlert] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [serverStats, setServerStats] = useState<ServerStatus>({});
  const [latestTranscript, setLatestTranscript] = useState<TranscriptItem | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [explicitMood, setExplicitMood] = useState<AgentExpression | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Camera On/Off & Vision/Voice Agent Mode
  const [cameraEnabled, setCameraEnabled] = useState<boolean>(true);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("user");
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [framesSent, setFramesSent] = useState<number>(0);
  const [recognizedFaces, setRecognizedFaces] = useState<string[]>([]);
  const [unknownFaceCount, setUnknownFaceCount] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isStreamingRef = useRef<boolean>(true);
  const cameraEnabledRef = useRef<boolean>(true);

  const { httpBase, wsCameraUrl } = useMemo(() => normalizeBackendUrls(backendUrl), [backendUrl]);

  useEffect(() => {
    isStreamingRef.current = isStreaming;
  }, [isStreaming]);

  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "mode", vision_enabled: cameraEnabled }));
    }
  }, [cameraEnabled]);

  // Initialize backend URL: ?backend= query param -> localStorage -> local host-ip (if localhost) -> public HTTPS tunnel
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const queryBackend = params.get("backend");
    if (queryBackend) {
      setBackendUrl(queryBackend);
      localStorage.setItem("vision_backend_url", queryBackend);
      return;
    }

    const saved = localStorage.getItem("vision_backend_url");
    if (saved) {
      setBackendUrl(saved);
      return;
    }

    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      setBackendUrl(DEFAULT_LOCAL_BACKEND);
    } else if (window.location.protocol === "http:") {
      setBackendUrl(`http://${host}:8008`);
    } else {
      setBackendUrl(DEFAULT_PUBLIC_BACKEND);
    }
  }, []);

  const handleBackendUrlChange = (val: string) => {
    setBackendUrl(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("vision_backend_url", val);
    }
  };

  // Poll backend status & transcripts
  const checkServer = useCallback(async () => {
    try {
      const res = await fetch(`${httpBase}/api/status`, {
        headers: { "ngrok-skip-browser-warning": "true" },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = await res.json();
        setServerOnline(true);
        setServerStats({
          model: data.model,
          voice: data.voice,
          connected_speakers: data.connected_speakers ?? 0,
          connected_cameras: data.connected_cameras ?? 0,
          agent_mode: data.agent_mode,
        });
      } else {
        setServerOnline(false);
      }
    } catch {
      setServerOnline(false);
    }

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      try {
        const tRes = await fetch(`${httpBase}/api/transcripts`, {
          headers: { "ngrok-skip-browser-warning": "true" },
          signal: AbortSignal.timeout(3000),
        });
        if (tRes.ok) {
          const tData: TranscriptItem[] = await tRes.json();
          if (tData && tData.length > 0) {
            setLatestTranscript(tData[tData.length - 1]);
          }
        }
      } catch {
        // Ignore when offline
      }
    }
  }, [httpBase]);

  useEffect(() => {
    checkServer();
    const timer = setInterval(checkServer, 3000);
    return () => clearInterval(timer);
  }, [checkServer]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraError(null);
  }, []);

  // Start / Restart Webcam
  const startCamera = useCallback(async (mode: "environment" | "user") => {
    setCameraError(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (typeof window !== "undefined") {
      const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (!window.isSecureContext && !isLocal) {
        setCameraActive(false);
        setCameraError("Browser blocks camera on non-localhost HTTP. Open via HTTPS or localhost.");
        return;
      }
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraActive(false);
      setCameraError("Camera API unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === "function") {
        const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & { zoom?: { min: number; max: number } };
        if (caps.zoom && typeof caps.zoom.min === "number") {
          videoTrack.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] }).catch(() => {});
        }
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        streamRef.current = fallbackStream;
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
        }
        setCameraActive(true);
      } catch {
        setCameraActive(false);
        setCameraError("Camera permission denied. Allow camera access in your browser.");
      }
    }
  }, []);

  useEffect(() => {
    if (cameraEnabled) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraEnabled, facingMode, startCamera, stopCamera]);

  // Capture and send lightweight wide-angle JPEG frame to backend /ws/camera
  const sendFrame = useCallback(() => {
    const ws = wsRef.current;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (
      !cameraEnabledRef.current ||
      !ws ||
      ws.readyState !== WebSocket.OPEN ||
      ws.bufferedAmount > 65536 ||
      !video ||
      !canvas ||
      !video.videoWidth
    ) {
      return;
    }

    const maxWidth = 512;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const w = Math.floor(video.videoWidth * scale);
    const h = Math.floor(video.videoHeight * scale);
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.45);
    ws.send(JSON.stringify({ type: "frame", data: dataUrl }));
    setFramesSent((prev) => prev + 1);
  }, []);

  // Connect WebSocket to backend /ws/camera and sync mode + 1 FPS frames
  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let frameTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;

      try {
        const ws = new WebSocket(wsCameraUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsConnected(true);
          ws.send(JSON.stringify({ type: "mode", vision_enabled: cameraEnabledRef.current }));
          if (frameTimer) clearInterval(frameTimer);
          frameTimer = setInterval(() => {
            if (cameraEnabledRef.current && isStreamingRef.current) {
              sendFrame();
            }
          }, 1000);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === "transcript" && msg.text) {
              setLatestTranscript({ role: msg.role, text: msg.text });
              if (msg.role === "user") {
                setExplicitMood(null);
              }
            } else if (msg.type === "speech_state") {
              setIsSpeaking(Boolean(msg.speaking));
              setAudioLevel(typeof msg.level === "number" ? msg.level : 0);
            } else if (msg.type === "expression" && msg.mood) {
              setExplicitMood(msg.mood as AgentExpression);
            } else if (msg.type === "face_recognition") {
              setRecognizedFaces(Array.isArray(msg.known_names) ? msg.known_names : []);
              setUnknownFaceCount(typeof msg.unknown_count === "number" ? msg.unknown_count : 0);
            }
          } catch {
            // Ignore malformed messages
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (frameTimer) clearInterval(frameTimer);
          if (!disposed) {
            reconnectTimer = setTimeout(connect, 2500);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (frameTimer) clearInterval(frameTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [wsCameraUrl, sendFrame]);

  const handleTestAndSave = async () => {
    setIsSaving(true);
    setAlert({ type: "info", msg: `Testing connection to ${httpBase}...` });
    try {
      const res = await fetch(`${httpBase}/api/status`, {
        headers: { "ngrok-skip-browser-warning": "true" },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        localStorage.setItem("vision_backend_url", backendUrl);
        setAlert({ type: "success", msg: `Connected to backend (${httpBase})!` });
        checkServer();
      } else {
        setAlert({ type: "error", msg: `Backend returned status ${res.status}.` });
      }
    } catch {
      setAlert({ type: "error", msg: `Could not reach ${httpBase}. Make sure the backend server is running.` });
    } finally {
      setIsSaving(false);
    }
  };

  const isSpeakerActive = serverOnline && (serverStats.connected_speakers ?? 0) > 0;
  const agentExpression = useMemo(
    () => explicitMood || detectExpression(latestTranscript?.text, latestTranscript?.role),
    [explicitMood, latestTranscript]
  );
  const expressionMeta = EXPRESSION_META[agentExpression];

  useEffect(() => {
    if (latestTranscript?.role === "gemini") {
      setIsSpeaking(true);
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      speakTimerRef.current = setTimeout(() => setIsSpeaking(false), 2800);
    } else if (latestTranscript?.role === "user") {
      setIsSpeaking(false);
    }
    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [latestTranscript]);

  return (
    <main
      className={`relative w-full h-[100dvh] max-w-full overflow-hidden select-none transition-colors duration-300 ${
        cameraEnabled
          ? "bg-slate-950 text-slate-800"
          : "bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100"
      }`}
    >
      {/* Full-Screen Live Camera Eye (when Camera ON) */}
      {cameraEnabled && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-contain ${cameraActive ? "opacity-100" : "opacity-0"}`}
        />
      )}

      {/* Voice Agent View with Full-Screen Smart Robot Face (when Camera OFF) */}
      {!cameraEnabled && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center gap-5">
          <AgentFace
            expression={agentExpression}
            isSpeaking={isSpeaking}
            audioLevel={audioLevel}
            size="lg"
          />
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-xs font-semibold text-slate-200">
              <span>{expressionMeta.emoji}</span>
              <span>{isSpeaking ? "Speaking" : expressionMeta.label}</span>
            </div>
            <p className="text-xs text-slate-400 pt-0.5">
              Camera is off. Turn Camera ON below to switch to Vision Agent.
            </p>
          </div>
        </div>
      )}

      {/* Compact Floating Expression Avatar (when Camera ON) */}
      {cameraEnabled && cameraActive && (
        <div className="absolute bottom-24 left-4 sm:left-6 z-20 flex flex-col items-center gap-1 pointer-events-none">
          {(recognizedFaces.length > 0 || unknownFaceCount > 0) && (
            <span
              className={`px-2.5 py-0.5 rounded-full backdrop-blur-md border text-[10px] font-semibold shadow-sm ${
                recognizedFaces.length > 0
                  ? "bg-emerald-950/85 border-emerald-500/60 text-emerald-200"
                  : "bg-amber-950/85 border-amber-500/60 text-amber-200"
              }`}
            >
              {recognizedFaces.length > 0
                ? `👤 ${recognizedFaces.join(", ")}${unknownFaceCount > 0 ? ` (+${unknownFaceCount})` : ""}`
                : "👤 Unknown person"}
            </span>
          )}
          <AgentFace
            expression={agentExpression}
            isSpeaking={isSpeaking}
            audioLevel={audioLevel}
            size="sm"
          />
          <span className="px-2 py-0.5 rounded-full bg-slate-900/85 backdrop-blur-md border border-slate-700 text-[10px] font-semibold text-slate-200 shadow-sm">
            {expressionMeta.emoji} {isSpeaking ? "Speaking" : expressionMeta.label}
          </span>
        </div>
      )}

      {/* Camera Error / Permission Fallback (when Camera ON but blocked) */}
      {cameraEnabled && !cameraActive && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center text-white bg-slate-900/95 gap-3">
          <Camera className="w-10 h-10 text-blue-400" />
          <p className="text-sm text-slate-300 max-w-sm leading-relaxed">
            {cameraError || "Starting camera eye..."}
          </p>
          {cameraError && (
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Retry Camera
            </button>
          )}
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {/* Floating Top Bar */}
      <header className="absolute top-0 left-0 right-0 z-20 p-4 sm:p-6 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/85 backdrop-blur-md border border-slate-700/80 shadow-sm text-xs font-medium text-slate-200">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isSpeakerActive
                ? "bg-emerald-500 shadow-[0_0_8px_#10b981]"
                : serverOnline
                ? "bg-sky-400"
                : "bg-slate-500"
            }`}
          />
          <span>
            {isSpeakerActive
              ? "Speaker Online"
              : serverOnline
              ? "Backend Online"
              : "Backend Offline"}
          </span>

          <span
            className={`pl-2 border-l border-slate-700 font-semibold text-[11px] ${
              cameraEnabled ? "text-sky-400" : "text-indigo-400"
            }`}
          >
            {cameraEnabled
              ? isStreaming
                ? wsConnected
                  ? `Vision Agent • ${framesSent}f`
                  : "Vision Agent • Connecting..."
                : "Vision Agent • Paused"
              : "Voice Agent"}
          </span>
        </div>

        {/* Top-Right "backend config" button */}
        <button
          type="button"
          onClick={() => setShowConfig(true)}
          className="pointer-events-auto px-4 py-1.5 rounded-md bg-slate-900/85 backdrop-blur-md border border-sky-500/70 text-sky-400 hover:bg-slate-800 font-mono text-sm font-semibold shadow-sm transition-colors flex items-center gap-2"
        >
          <Sliders className="w-4 h-4" />
          backend config
        </button>
      </header>

      {/* Floating Bottom Controls & Subtitles */}
      <footer className="absolute bottom-0 left-0 right-0 z-20 p-5 sm:p-8 flex flex-col items-center gap-4 pointer-events-none">
        {/* Live Subtitle / Status Line */}
        <div className="pointer-events-auto max-w-md text-center px-4">
          {latestTranscript ? (
            <p className="text-xs sm:text-sm text-slate-200 bg-slate-900/85 backdrop-blur-md border border-slate-700 rounded-full px-4 py-1.5 shadow-sm inline-block">
              <span className="font-semibold text-sky-400 mr-1.5">
                {latestTranscript.role === "user" ? "You:" : "Gemini:"}
              </span>
              {latestTranscript.text}
            </p>
          ) : (
            <p className="text-xs text-slate-300 bg-slate-900/80 backdrop-blur-md border border-slate-700/80 rounded-full px-3.5 py-1 shadow-sm inline-block">
              {cameraEnabled
                ? cameraActive && wsConnected && isStreaming
                  ? `Vision Agent Active`
                  : `Backend: ${httpBase}`
                : `Voice Agent Active`}
            </p>
          )}
        </div>

        {/* Bottom Action Buttons */}
        <div className="pointer-events-auto flex items-center justify-center gap-6">
          {/* Camera ON / OFF Toggle */}
          <button
            type="button"
            onClick={() => setCameraEnabled((prev) => !prev)}
            title={cameraEnabled ? "Turn Camera OFF (Switch to Voice Agent)" : "Turn Camera ON (Switch to Vision Agent)"}
            className={`h-14 px-5 rounded-full border-[3px] flex items-center justify-center gap-2 shadow-md font-semibold text-xs transition-all hover:scale-105 active:scale-95 ${
              cameraEnabled
                ? "border-blue-500 bg-blue-600 text-white hover:bg-blue-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {cameraEnabled ? (
              <>
                <Video className="w-5 h-5" />
                <span>Camera ON</span>
              </>
            ) : (
              <>
                <VideoOff className="w-5 h-5 text-rose-500" />
                <span>Camera OFF</span>
              </>
            )}
          </button>

          {cameraEnabled && (
            <>
              <button
                type="button"
                onClick={() => setFacingMode((prev) => (prev === "user" ? "environment" : "user"))}
                title="Flip Front / Back Camera"
                className="w-14 h-14 rounded-full border-[3px] border-blue-500 bg-white/90 backdrop-blur-sm hover:bg-white text-blue-600 flex items-center justify-center shadow-md transition-all hover:scale-105 active:scale-95"
              >
                <SwitchCamera className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={() => setIsStreaming((prev) => !prev)}
                title={isStreaming ? "Pause Frame Stream" : "Resume Frame Stream"}
                className={`w-14 h-14 rounded-full border-[3px] border-blue-500 flex items-center justify-center shadow-md transition-all hover:scale-105 active:scale-95 ${
                  isStreaming
                    ? "bg-white/90 backdrop-blur-sm hover:bg-white text-blue-600"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {isStreaming ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
              </button>
            </>
          )}
        </div>
      </footer>

      {/* Backend Config Modal */}
      {showConfig && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowConfig(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-5 space-y-4 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Backend Configuration</h2>
                <p className="text-[11px] text-slate-500">
                  Connect Vercel HTTPS frontend to your backend tunnel or local IP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {alert && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-xl text-xs border ${
                  alert.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : alert.type === "error"
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-blue-50 border-blue-200 text-blue-800"
                }`}
              >
                {alert.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : alert.type === "error" ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                )}
                <span className="flex-1">{alert.msg}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Backend URL (HTTPS Tunnel or Local IP)</label>
                <input
                  type="text"
                  value={backendUrl}
                  onChange={(e) => handleBackendUrlChange(e.target.value)}
                  placeholder="https://hardware.pravakta.ai"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-blue-500 focus:bg-white rounded-xl text-sm outline-none font-mono"
                />
                <p className="text-[10px] text-slate-400">
                  WebSocket: <span className="font-mono text-slate-500">{wsCameraUrl}</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Speaker Volume</span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                    {volume}%
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="80"
                  value={volume}
                  onChange={(e) => setVolume(parseInt(e.target.value, 10))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={handleTestAndSave}
                disabled={isSaving}
                className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Save &amp; Connect Backend
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
