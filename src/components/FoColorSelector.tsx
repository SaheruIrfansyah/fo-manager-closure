import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { FOColor } from '../types/closure';
import { FO_COLOR_SEQUENCE, getFoColorSpec } from '../utils/foColors';

interface FoColorSelectorProps {
  value: FOColor;
  onChange: (color: FOColor) => void;
  ariaLabel: string;
}

export const FoColorSelector: React.FC<FoColorSelectorProps> = ({
  value,
  onChange,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const currentSpec = getFoColorSpec(value);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      if (!buttonRef.current) return;
      const rect = buttonRef.current.getBoundingClientRect();
      const popoverHeight = 230;
      const popoverWidth = 224;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < popoverHeight && rect.top > popoverHeight
          ? rect.top - popoverHeight - 4
          : rect.bottom + 4;
      const left = Math.min(rect.left, window.innerWidth - popoverWidth - 12);
      setCoords({ top, left });
    };

    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div className="relative inline-block w-full min-w-[98px]">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white hover:border-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600 transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-sm shrink-0 border"
            style={{
              backgroundColor: currentSpec.hex,
              borderColor: currentSpec.borderHex,
            }}
            aria-hidden="true"
          />
          <span className="truncate text-slate-900">{currentSpec.name}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      </button>

      {open && coords && (
        <div
          ref={popoverRef}
          role="listbox"
          aria-label={ariaLabel}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-50 w-56 bg-white border border-slate-300 rounded-lg shadow-xl p-2 grid grid-cols-2 gap-1"
        >
          {FO_COLOR_SEQUENCE.map((spec) => {
            const isSelected = spec.name === value;
            return (
              <button
                key={spec.name}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(spec.name);
                  setOpen(false);
                }}
                className={`flex items-center gap-2 px-2 py-1.5 text-xs font-medium rounded border text-left transition-colors ${
                  isSelected
                    ? 'border-blue-700 bg-blue-50 text-blue-950 font-semibold'
                    : 'border-transparent hover:bg-slate-100 text-slate-800'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm shrink-0 border"
                  style={{
                    backgroundColor: spec.hex,
                    borderColor: spec.borderHex,
                  }}
                  aria-hidden="true"
                />
                <span className="tabular-nums text-[11px] text-slate-400 w-3.5 shrink-0">
                  {spec.index}
                </span>
                <span className="truncate">{spec.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
