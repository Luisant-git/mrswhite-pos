import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ZoomableImageModalProps {
  src: string;
  alt: string;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

const clampScale = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(value.toFixed(2))));

const getTouchDistance = (touches: React.TouchList) => {
  if (touches.length < 2) return 0;
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
};

export const ZoomableImageModal = ({ src, alt, onClose }: ZoomableImageModalProps) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') handleZoomBy(0.5);
      else if (e.key === '-') handleZoomBy(-0.5);
      else if (e.key === '0') resetZoom();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const applyScale = (nextRaw: number) => {
    const next = clampScale(nextRaw);
    setScale(next);
    if (next <= 1.01) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleZoomBy = (delta: number) => {
    setScale((prev) => {
      const next = clampScale(prev + delta);
      if (next <= 1.01) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const toggleDoubleTapZoom = () => {
    if (scale > 1.2) {
      resetZoom();
    } else {
      applyScale(2.25);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    handleZoomBy(delta);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    setOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = { dist: getTouchDistance(e.touches), scale };
      dragStartRef.current = null;
      return;
    }
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTimeRef.current < 260) {
        lastTapTimeRef.current = 0;
        toggleDoubleTapZoom();
        return;
      }
      lastTapTimeRef.current = now;
      if (scale > 1) {
        setIsDragging(true);
        dragStartRef.current = {
          x: e.touches[0].clientX - offset.x,
          y: e.touches[0].clientY - offset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const currentDist = getTouchDistance(e.touches);
      if (pinchStartRef.current.dist > 0) {
        const ratio = currentDist / pinchStartRef.current.dist;
        applyScale(pinchStartRef.current.scale * ratio);
      }
      return;
    }
    if (e.touches.length === 1 && isDragging && dragStartRef.current && scale > 1) {
      setOffset({
        x: e.touches[0].clientX - dragStartRef.current.x,
        y: e.touches[0].clientY - dragStartRef.current.y,
      });
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
    setIsDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/92 backdrop-blur-xs flex flex-col select-none"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 py-3 text-white bg-black/40 border-b border-white/10 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="font-bold text-sm sm:text-base truncate">{alt}</h3>
          <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white/15 text-emerald-300 shrink-0">
            {Math.round(scale * 100)}%
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors shrink-0"
          aria-label="Close image zoom"
        >
          <X size={20} />
        </button>
      </div>

      {/* Interactive Zoom Stage */}
      <div
        className={`flex-1 flex items-center justify-center overflow-hidden p-4 touch-none ${
          scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
        onClick={(e) => e.stopPropagation()}
        onWheel={handleWheel}
        onDoubleClick={toggleDoubleTapZoom}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 160ms ease-out',
          }}
          className="max-h-[78vh] max-w-[92vw] object-contain rounded-lg bg-white p-1 shadow-2xl"
        />
      </div>

      {/* Bottom Zoom Controls (Thumb-Friendly for Mobile + Slider for Desktop) */}
      <div
        className="px-4 py-3 bg-black/50 border-t border-white/10 flex flex-col items-center gap-1.5 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 sm:gap-3 bg-white/10 border border-white/15 rounded-2xl px-3 py-1.5">
          <button
            type="button"
            disabled={scale <= MIN_SCALE}
            onClick={() => handleZoomBy(-0.5)}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
            title="Zoom Out"
          >
            <ZoomOut size={18} />
          </button>

          <input
            type="range"
            min={MIN_SCALE}
            max={MAX_SCALE}
            step={0.1}
            value={scale}
            onChange={(e) => applyScale(parseFloat(e.target.value))}
            className="hidden sm:block w-36 accent-emerald-400 cursor-pointer"
            aria-label="Zoom level"
          />

          <span className="sm:hidden text-xs font-black text-white min-w-[48px] text-center">
            {Math.round(scale * 100)}%
          </span>

          <button
            type="button"
            disabled={scale >= MAX_SCALE}
            onClick={() => handleZoomBy(0.5)}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
            title="Zoom In"
          >
            <ZoomIn size={18} />
          </button>

          <button
            type="button"
            disabled={scale <= MIN_SCALE && offset.x === 0 && offset.y === 0}
            onClick={resetZoom}
            className="px-2.5 h-9 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 transition-colors"
            title="Reset Zoom"
          >
            <RotateCcw size={14} />
            <span>Reset</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-300 text-center">
          <span className="sm:hidden">Pinch, double-tap, or tap + / - to zoom • Drag to move</span>
          <span className="hidden sm:inline">Scroll wheel, double-click, or use + / - to zoom • Drag to pan</span>
        </p>
      </div>
    </div>
  );
};
