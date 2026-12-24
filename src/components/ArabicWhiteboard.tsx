import React, { useMemo, useState } from 'react';
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { WhiteboardBoxTone, WhiteboardDiagramSpec } from '../types/curriculum';

const TONE_STYLES: Record<
  WhiteboardBoxTone,
  { stroke: string; fill: string; headerFill: string; labelColor: string }
> = {
  sky: {
    stroke: '#38BDF8',
    fill: '#0F2237',
    headerFill: '#16324F',
    labelColor: '#7DD3FC',
  },
  red: {
    stroke: '#EF4444',
    fill: '#2B151B',
    headerFill: '#3F1B24',
    labelColor: '#FCA5A5',
  },
  emerald: {
    stroke: '#10B981',
    fill: '#0E2823',
    headerFill: '#123A32',
    labelColor: '#6EE7B7',
  },
  amber: {
    stroke: '#F59E0B',
    fill: '#2A1F10',
    headerFill: '#3D2C13',
    labelColor: '#FCD34D',
  },
};

function wrapArabicText(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

interface ArabicWhiteboardProps {
  spec: WhiteboardDiagramSpec;
  compact?: boolean;
}

export const ArabicWhiteboard: React.FC<ArabicWhiteboardProps> = ({ spec, compact = false }) => {
  const [zoomOpen, setZoomOpen] = useState(false);
  const [scale, setScale] = useState(1);

  const layout = useMemo(() => {
    const W = 360;
    const padX = 14;
    const boxW = W - padX * 2;
    let y = 14;

    const highlightLines = spec.sentenceHighlightAr
      ? wrapArabicText(spec.sentenceHighlightAr, 38)
      : [];
    const highlightH = highlightLines.length > 0 ? 18 + highlightLines.length * 20 : 0;
    const highlightY = y;
    if (highlightH > 0) y += highlightH + 14;

    const computedBoxes = spec.boxes.map((box) => {
      const contentLines = wrapArabicText(box.contentAr, 36);
      const subLines = box.subnoteAr ? wrapArabicText(box.subnoteAr, 40) : [];
      const headerH = 26;
      const bodyH =
        12 + contentLines.length * 20 + (subLines.length > 0 ? 6 + subLines.length * 17 : 0) + 10;
      const totalH = headerH + bodyH;
      const boxY = y;
      y += totalH;
      const arrowY = box.arrowToNext ? y : null;
      if (box.arrowToNext) {
        y += 28;
      } else {
        y += 12;
      }
      return {
        box,
        boxY,
        headerH,
        totalH,
        contentLines,
        subLines,
        arrowY,
      };
    });

    const summaryLines = wrapArabicText(spec.ruleSummaryAr, 40);
    const summaryY = y;
    const summaryH = 18 + summaryLines.length * 18;
    y += summaryH + 12;

    return {
      W,
      H: y,
      padX,
      boxW,
      highlightY,
      highlightH,
      highlightLines,
      computedBoxes,
      summaryY,
      summaryH,
      summaryLines,
    };
  }, [spec]);

  const renderSvg = (extraClass = '') => (
    <svg
      viewBox={`0 0 ${layout.W} ${layout.H}`}
      className={`w-full h-auto block select-none ${extraClass}`}
      role="img"
      aria-label={spec.titleAr}
    >
      <defs>
        <marker
          id="wb-arrow-sky"
          markerWidth="8"
          markerHeight="8"
          refX="4"
          refY="4"
          orient="auto"
        >
          <path d="M1,1 L7,4 L1,7 Z" fill="#38BDF8" />
        </marker>
      </defs>

      <rect x="0" y="0" width={layout.W} height={layout.H} rx="12" fill="#0B1324" />

      {layout.highlightH > 0 && (
        <g>
          <rect
            x={layout.padX}
            y={layout.highlightY}
            width={layout.boxW}
            height={layout.highlightH}
            rx="8"
            fill="#132238"
            stroke="#334155"
            strokeWidth="1"
          />
          {layout.highlightLines.map((line, i) => (
            <text
              key={i}
              x={layout.W / 2}
              y={layout.highlightY + 22 + i * 20}
              textAnchor="middle"
              direction="rtl"
              unicodeBidi="plaintext"
              fill="#F8FAFC"
              fontFamily="Cairo, sans-serif"
              fontSize="12.5"
              fontWeight="700"
            >
              {line}
            </text>
          ))}
        </g>
      )}

      {layout.computedBoxes.map(({ box, boxY, headerH, totalH, contentLines, subLines, arrowY }) => {
        const tone = TONE_STYLES[box.tone];
        return (
          <g key={box.id}>
            <rect
              x={layout.padX}
              y={boxY}
              width={layout.boxW}
              height={totalH}
              rx="9"
              fill={tone.fill}
              stroke={tone.stroke}
              strokeWidth="1.4"
            />
            <path
              d={`M ${layout.padX + 9} ${boxY} H ${layout.padX + layout.boxW - 9} Q ${layout.padX + layout.boxW} ${boxY} ${layout.padX + layout.boxW} ${boxY + 9} V ${boxY + headerH} H ${layout.padX} V ${boxY + 9} Q ${layout.padX} ${boxY} ${layout.padX + 9} ${boxY} Z`}
              fill={tone.headerFill}
            />
            <text
              x={layout.padX + layout.boxW - 12}
              y={boxY + 17.5}
              textAnchor="start"
              direction="rtl"
              unicodeBidi="plaintext"
              fill={tone.labelColor}
              fontFamily="Cairo, sans-serif"
              fontSize="11.5"
              fontWeight="700"
            >
              {box.labelAr}
            </text>

            {contentLines.map((line, idx) => (
              <text
                key={idx}
                x={layout.padX + layout.boxW - 12}
                y={boxY + headerH + 20 + idx * 20}
                textAnchor="start"
                direction="rtl"
                unicodeBidi="plaintext"
                fill="#F1F5F9"
                fontFamily="Cairo, sans-serif"
                fontSize="12.2"
                fontWeight="600"
              >
                {line}
              </text>
            ))}

            {subLines.map((line, idx) => (
              <text
                key={idx}
                x={layout.padX + layout.boxW - 12}
                y={boxY + headerH + 24 + contentLines.length * 20 + idx * 17}
                textAnchor="start"
                direction="rtl"
                unicodeBidi="plaintext"
                fill="#CBD5E1"
                fontFamily="Cairo, sans-serif"
                fontSize="10.8"
              >
                {line}
              </text>
            ))}

            {arrowY !== null && box.arrowToNext && (
              <g>
                <line
                  x1={layout.W / 2}
                  y1={arrowY + 2}
                  x2={layout.W / 2}
                  y2={arrowY + 22}
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  markerEnd="url(#wb-arrow-sky)"
                />
                <text
                  x={layout.W / 2 - 14}
                  y={arrowY + 17}
                  textAnchor="start"
                  direction="rtl"
                  unicodeBidi="plaintext"
                  fill="#94A3B8"
                  fontFamily="Cairo, sans-serif"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {box.arrowToNext}
                </text>
              </g>
            )}
          </g>
        );
      })}

      <g>
        <rect
          x={layout.padX}
          y={layout.summaryY}
          width={layout.boxW}
          height={layout.summaryH}
          rx="8"
          fill="#0F2A24"
          stroke="#10B981"
          strokeWidth="1"
          strokeDasharray="4 3"
        />
        {layout.summaryLines.map((line, idx) => (
          <text
            key={idx}
            x={layout.W / 2}
            y={layout.summaryY + 19 + idx * 18}
            textAnchor="middle"
            direction="rtl"
            unicodeBidi="plaintext"
            fill="#A7F3D0"
            fontFamily="Cairo, sans-serif"
            fontSize="11.2"
            fontWeight="600"
          >
            {line}
          </text>
        ))}
      </g>
    </svg>
  );

  return (
    <section
      className="rounded-xl bg-[#1E293B] border border-slate-700/80 overflow-hidden"
      aria-label="Visual Whiteboard"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-700/70 bg-slate-900/60">
        <div className="min-w-0 flex-1 text-right" dir="rtl">
          <h3 className="font-ar text-sm sm:text-base font-bold text-slate-100 truncate">
            {spec.titleAr}
          </h3>
          {!compact && (
            <p className="font-ar text-xs text-slate-400 truncate">{spec.subtitleAr}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setScale(1);
            setZoomOpen(true);
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Zoom whiteboard"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Zoom</span>
        </button>
      </div>

      <div className="p-3 bg-[#0B1324]">{renderSvg()}</div>

      <div className="px-4 py-2.5 bg-slate-900/70 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="text-sky-300">Sky: Given / Core Rule</span>
        <span aria-hidden="true">·</span>
        <span className="text-red-300">Red: Exam Trap</span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-300">Amber: Watch-Out</span>
        <span aria-hidden="true">·</span>
        <span className="text-emerald-300">Emerald: Secured Mark</span>
      </div>

      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed Whiteboard"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800 max-w-4xl w-full mx-auto">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.8, Number((s - 0.2).toFixed(2))))}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-xs text-slate-300 px-2">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(2, Number((s + 0.2).toFixed(2))))}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium inline-flex items-center gap-1.5 border border-slate-600 cursor-pointer"
              aria-label="Close zoomed whiteboard"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
          <div className="flex-1 overflow-auto mt-4 flex items-start justify-center">
            <div
              className="w-full max-w-xl transition-transform origin-top"
              style={{ transform: `scale(${scale})` }}
            >
              {renderSvg()}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
