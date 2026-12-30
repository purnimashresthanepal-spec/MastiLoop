import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

export interface ThemedSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface ThemedSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ThemedSelectOption[];
  title?: string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  dark?: boolean;
  className?: string;
  testId?: string;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  id,
  value,
  onChange,
  options,
  title,
  placeholder = 'Select an option',
  ariaLabel,
  disabled = false,
  dark = false,
  className = '',
  testId,
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? placeholder;
  const sheetTitle = title || ariaLabel || 'Choose an option';

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-testid={testId}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 text-left text-sm transition focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
          dark
            ? 'border-slate-700 bg-slate-900 text-slate-100 hover:border-indigo-400 focus:border-indigo-400'
            : 'border-[#DDD7EE] bg-white text-[#201C2B] hover:border-[#6C4CF1]/70 focus:border-[#6C4CF1]'
        } ${className}`}
      >
        <span className={`truncate ${!selectedOption ? (dark ? 'text-slate-400' : 'text-[#716D7D]') : ''}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          } ${dark ? 'text-slate-400' : 'text-[#6C4CF1]'}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="presentation"
            className="fixed inset-0 z-[140] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={sheetTitle}
              data-testid={testId ? `${testId}-menu` : undefined}
              className={`flex max-h-[78dvh] w-full flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:max-w-sm sm:rounded-3xl ${
                dark
                  ? 'border-slate-700 bg-[#141222] text-slate-100'
                  : 'border-[#E7E3F3] bg-white text-[#201C2B]'
              }`}
            >
              {/* Drag indicator bar on mobile */}
              <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
                <span
                  className={`h-1 w-10 rounded-full ${
                    dark ? 'bg-white/20' : 'bg-[#DDD7EE]'
                  }`}
                />
              </div>

              {/* Header */}
              <div
                className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${
                  dark ? 'border-slate-800' : 'border-[#EFEBF9]'
                }`}
              >
                <h3 className="font-display text-[15px] font-bold truncate">{sheetTitle}</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                    dark
                      ? 'text-slate-300 hover:bg-white/10'
                      : 'text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#201C2B]'
                  }`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Options list */}
              <ul
                role="listbox"
                aria-label={sheetTitle}
                className="overflow-y-auto px-2 py-2 space-y-0.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                {options.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <li key={opt.value} role="none">
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={opt.disabled}
                        onClick={() => handleSelect(opt.value)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left text-sm transition disabled:opacity-45 ${
                          selected
                            ? dark
                              ? 'bg-[#6C4CF1]/25 font-semibold text-white'
                              : 'bg-[#F3F0FF] font-semibold text-[#6C4CF1]'
                            : dark
                              ? 'text-slate-200 hover:bg-white/10'
                              : 'text-[#201C2B] hover:bg-[#F8F7FC]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                            selected
                              ? 'bg-[#6C4CF1] text-white'
                              : dark
                                ? 'border border-slate-600'
                                : 'border border-[#DDD7EE]'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
