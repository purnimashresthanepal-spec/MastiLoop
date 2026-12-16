import React from 'react';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type { ToastNotice } from '../types';

interface ToastStackProps {
  toasts: ToastNotice[];
  inCall?: boolean;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, inCall = false }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className={
        inCall
          ? 'pointer-events-none fixed top-20 left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4'
          : 'pointer-events-none fixed top-16 left-1/2 z-50 flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4 lg:top-auto lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0'
      }
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#2BAE7B] shrink-0" aria-hidden="true" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-[#E99A36] shrink-0" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 text-[#6C4CF1] shrink-0" aria-hidden="true" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[#E7E3F3] bg-white px-4 py-3 text-sm font-medium text-[#201C2B] shadow-lg"
          >
            {icon}
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
};
