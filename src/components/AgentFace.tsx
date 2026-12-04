"use client";

import React from "react";

export type AgentExpression =
  | "neutral"
  | "happy"
  | "thinking"
  | "surprised"
  | "sad"
  | "serious";

export const EXPRESSION_META: Record<
  AgentExpression,
  { label: string; emoji: string; accent: string; glow: string }
> = {
  neutral: {
    label: "Listening",
    emoji: "🙂",
    accent: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.45)",
  },
  happy: {
    label: "Happy",
    emoji: "😄",
    accent: "#34d399",
    glow: "rgba(52, 211, 153, 0.55)",
  },
  thinking: {
    label: "Confused / Thinking",
    emoji: "😕",
    accent: "#a78bfa",
    glow: "rgba(167, 139, 250, 0.5)",
  },
  surprised: {
    label: "Surprised",
    emoji: "😮",
    accent: "#fbbf24",
    glow: "rgba(251, 191, 36, 0.55)",
  },
  sad: {
    label: "Crying / Sad",
    emoji: "😢",
    accent: "#60a5fa",
    glow: "rgba(96, 165, 250, 0.45)",
  },
  serious: {
    label: "Focused",
    emoji: "🧐",
    accent: "#f87171",
    glow: "rgba(248, 113, 113, 0.5)",
  },
};

export function detectExpression(
  text: string | undefined,
  role: "user" | "gemini" | undefined
): AgentExpression {
  if (!text) return "neutral";
  const t = text.toLowerCase();

  if (role === "user") return "thinking";

  if (/\b(wow|whoa|arrey|amazing|incredible|unbelievable|oh my|omg)\b/.test(t)) {
    return "surprised";
  }
  if (
    /\b(sorry|sad|unfortunately|can't|cannot|unable|problem|issue|broken|bad|miss|apologize|tough)\b/.test(
      t
    )
  ) {
    return "sad";
  }
  if (
    /\b(warning|careful|important|danger|stop|must|never|alert|critical|error)\b/.test(
      t
    )
  ) {
    return "serious";
  }
  if (
    /\b(haha|hehe|happy|great|awesome|wonderful|nice|love|glad|welcome|namaste|hello|hi|bilkul|good|fun|enjoy|perfect)\b/.test(
      t
    ) ||
    t.includes("!")
  ) {
    return "happy";
  }
  if (
    /\b(hmm|wait|let me|maybe|perhaps|curious|interesting|wonder|think|check)\b/.test(
      t
    ) ||
    t.includes("?")
  ) {
    return "thinking";
  }
  return "neutral";
}

interface AgentFaceProps {
  expression: AgentExpression;
  isSpeaking?: boolean;
  audioLevel?: number; // 0.0 to 1.0 real-time RMS level
  size?: "lg" | "sm";
}

export function AgentFace({
  expression,
  isSpeaking = false,
  audioLevel = 0,
  size = "lg",
}: AgentFaceProps) {
  const meta = EXPRESSION_META[expression];
  const level = isSpeaking ? Math.max(0.22, Math.min(1, audioLevel)) : 0;
  const barMultipliers = [0.55, 0.85, 1.0, 0.85, 0.55];

  // Compact floating smart-display pill when Camera is ON
  if (size === "sm") {
    return (
      <div
        className="w-24 h-16 rounded-2xl flex items-center justify-center transition-all duration-300 relative bg-slate-950/90 backdrop-blur-md"
        style={{
          border: `2px solid ${meta.accent}`,
          boxShadow: isSpeaking
            ? `0 0 20px ${meta.glow}`
            : `0 6px 18px rgba(2, 6, 23, 0.5)`,
        }}
      >
        <svg
          viewBox="0 0 200 150"
          className="w-[88%] h-[88%] overflow-visible"
          aria-label={`Agent expression: ${meta.label}`}
        >
          <defs>
            <filter id="eyeGlowSm" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g
            className="animate-eye-blink"
            style={{ transformOrigin: "100px 58px" }}
            filter="url(#eyeGlowSm)"
          >
            {expression === "happy" && (
              <g stroke={meta.accent} strokeWidth="11" strokeLinecap="round" fill="none">
                <path d="M 48 66 Q 66 38 84 66" />
                <path d="M 116 66 Q 134 38 152 66" />
              </g>
            )}
            {expression === "neutral" && (
              <g fill={meta.accent}>
                <rect x="52" y="40" width="28" height="36" rx="14" />
                <rect x="120" y="40" width="28" height="36" rx="14" />
              </g>
            )}
            {expression === "thinking" && (
              <g fill={meta.accent}>
                <rect x="50" y="48" width="28" height="24" rx="12" />
                <rect x="120" y="34" width="30" height="40" rx="15" />
              </g>
            )}
            {expression === "surprised" && (
              <g fill={meta.accent}>
                <circle cx="66" cy="58" r="21" />
                <circle cx="134" cy="58" r="21" />
              </g>
            )}
            {expression === "sad" && (
              <g fill={meta.accent}>
                <rect x="50" y="46" width="28" height="30" rx="14" transform="rotate(-14 64 61)" />
                <rect x="122" y="46" width="28" height="30" rx="14" transform="rotate(14 136 61)" />
              </g>
            )}
            {expression === "serious" && (
              <g fill={meta.accent}>
                <polygon points="46,44 84,56 80,70 48,64" />
                <polygon points="154,44 116,56 120,70 152,64" />
              </g>
            )}
          </g>
          <g filter="url(#eyeGlowSm)">
            {isSpeaking ? (
              <g fill={meta.accent}>
                {barMultipliers.map((mult, idx) => {
                  const h = Math.max(6, Math.round(8 + level * 28 * mult));
                  const x = 72 + idx * 12;
                  const y = 114 - Math.round(h / 2);
                  return (
                    <rect
                      key={idx}
                      x={x}
                      y={y}
                      width="7"
                      height={h}
                      rx="3.5"
                      style={{ transition: "height 90ms ease-out, y 90ms ease-out" }}
                    />
                  );
                })}
              </g>
            ) : (
              <path
                d="M 80 112 Q 100 120 120 112"
                fill="none"
                stroke={meta.accent}
                strokeWidth="6"
                strokeLinecap="round"
              />
            )}
          </g>
        </svg>
      </div>
    );
  }

  // Full-Screen Curved Square Smart Robot Face (when Camera is OFF)
  return (
    <div
      className="relative flex items-center justify-center w-80 h-64 sm:w-[440px] sm:h-80 rounded-[2.5rem] bg-slate-950/85 backdrop-blur-md transition-all duration-300"
      style={{
        border: `3px solid ${meta.accent}`,
        boxShadow: isSpeaking
          ? `0 0 ${28 + Math.round(level * 28)}px ${meta.glow}, inset 0 0 28px rgba(255,255,255,0.04)`
          : `0 16px 40px rgba(2, 6, 23, 0.55), 0 0 22px ${meta.glow}, inset 0 0 20px rgba(255,255,255,0.03)`,
      }}
    >
      {/* Ambient Mood Glow inside curved square visor */}
      <div
        className="absolute inset-4 rounded-[2rem] blur-2xl transition-all duration-500 pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${meta.glow} 0%, transparent 72%)`,
          opacity: isSpeaking ? 0.5 + level * 0.35 : 0.28,
        }}
      />

      <svg
        viewBox="0 0 220 165"
        className="relative w-full h-full overflow-visible"
        aria-label={`Agent expression: ${meta.label}`}
      >
        <defs>
          <filter id="eyeGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* SMART-ROBOT GLOWING EYES */}
        <g
          className="animate-eye-blink"
          style={{ transformOrigin: "110px 64px" }}
          filter="url(#eyeGlow)"
        >
          {expression === "happy" && (
            <g stroke={meta.accent} strokeWidth="11" strokeLinecap="round" fill="none">
              <path d="M 46 72 Q 68 38 90 72" />
              <path d="M 130 72 Q 152 38 174 72" />
            </g>
          )}

          {expression === "neutral" && (
            <g fill={meta.accent}>
              <rect x="50" y="42" width="34" height="44" rx="17" />
              <rect x="136" y="42" width="34" height="44" rx="17" />
              <circle cx="62" cy="54" r="5" fill="#ffffff" opacity="0.88" />
              <circle cx="148" cy="54" r="5" fill="#ffffff" opacity="0.88" />
            </g>
          )}

          {expression === "thinking" && (
            <g fill={meta.accent}>
              <rect x="48" y="52" width="34" height="28" rx="14" />
              <rect x="136" y="36" width="36" height="48" rx="18" />
              <circle cx="70" cy="62" r="4" fill="#ffffff" opacity="0.88" />
              <circle cx="158" cy="48" r="5.5" fill="#ffffff" opacity="0.88" />
              <text x="184" y="36" fontSize="26" fontWeight="bold" fill={meta.accent}>?</text>
            </g>
          )}

          {expression === "surprised" && (
            <g fill={meta.accent}>
              <circle cx="67" cy="64" r="25" />
              <circle cx="153" cy="64" r="25" />
              <circle cx="58" cy="54" r="7" fill="#ffffff" opacity="0.92" />
              <circle cx="144" cy="54" r="7" fill="#ffffff" opacity="0.92" />
              <circle cx="77" cy="74" r="3" fill="#ffffff" opacity="0.7" />
              <circle cx="163" cy="74" r="3" fill="#ffffff" opacity="0.7" />
            </g>
          )}

          {expression === "sad" && (
            <g fill={meta.accent}>
              <rect
                x="48"
                y="50"
                width="34"
                height="36"
                rx="17"
                transform="rotate(-14 65 68)"
              />
              <rect
                x="138"
                y="50"
                width="34"
                height="36"
                rx="17"
                transform="rotate(14 155 68)"
              />
              <circle cx="60" cy="60" r="4" fill="#ffffff" opacity="0.85" />
              <circle cx="150" cy="60" r="4" fill="#ffffff" opacity="0.85" />
              <path d="M 54 92 Q 60 108 54 114 Q 48 108 54 92 Z" fill="#93c5fd" />
              <path d="M 166 92 Q 172 108 166 114 Q 160 108 166 92 Z" fill="#93c5fd" />
            </g>
          )}

          {expression === "serious" && (
            <g fill={meta.accent}>
              <polygon points="44,48 90,62 86,78 46,70" />
              <polygon points="176,48 130,62 134,78 174,70" />
            </g>
          )}
        </g>

        {/* MOUTH: Real-Time Audio Lip-Sync Waveform when Speaking, Expression Arc when Idle */}
        <g filter="url(#eyeGlow)">
          {isSpeaking ? (
            <g fill={meta.accent}>
              {barMultipliers.map((mult, idx) => {
                const h = Math.max(7, Math.round(10 + level * 36 * mult));
                const x = 78 + idx * 14;
                const y = 128 - Math.round(h / 2);
                return (
                  <rect
                    key={idx}
                    x={x}
                    y={y}
                    width="8"
                    height={h}
                    rx="4"
                    style={{ transition: "height 90ms ease-out, y 90ms ease-out" }}
                  />
                );
              })}
            </g>
          ) : (
            <>
              {expression === "happy" && (
                <path
                  d="M 82 118 Q 110 144 138 118"
                  fill="none"
                  stroke={meta.accent}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
              )}
              {expression === "neutral" && (
                <path
                  d="M 88 126 Q 110 135 132 126"
                  fill="none"
                  stroke={meta.accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              )}
              {expression === "thinking" && (
                <g fill={meta.accent}>
                  <circle cx="92" cy="128" r="4.5" opacity="0.7" />
                  <circle cx="110" cy="128" r="4.5" opacity="0.95" />
                  <circle cx="128" cy="128" r="4.5" opacity="0.7" />
                </g>
              )}
              {expression === "surprised" && (
                <ellipse
                  cx="110"
                  cy="128"
                  rx="13"
                  ry="15"
                  fill="none"
                  stroke={meta.accent}
                  strokeWidth="6"
                />
              )}
              {expression === "sad" && (
                <path
                  d="M 88 134 Q 110 118 132 134"
                  fill="none"
                  stroke={meta.accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              )}
              {expression === "serious" && (
                <line
                  x1="88"
                  y1="128"
                  x2="132"
                  y2="128"
                  stroke={meta.accent}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              )}
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
