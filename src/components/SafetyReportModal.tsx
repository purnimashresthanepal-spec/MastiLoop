import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface SafetyReportModalProps {
  targetType: 'person' | 'room' | 'message' | 'post';
  targetName: string;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => void;
  onBlockAlso?: () => void;
}

const REASONS = [
  'Harassment or unkind behavior',
  'Spam or suspicious link',
  'Fake account or impersonation',
  'Possible underage user (under 18)',
  'Inappropriate room content',
  'Inappropriate post or image',
];

export const SafetyReportModal: React.FC<SafetyReportModalProps> = ({
  targetType,
  targetName,
  onClose,
  onSubmit,
  onBlockAlso,
}) => {
  const [reason, setReason] = useState(
    targetType === 'post' ? 'Inappropriate post or image' : REASONS[0],
  );
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(Boolean(onBlockAlso));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit(reason, details.trim());
    if (alsoBlock && onBlockAlso) {
      onBlockAlso();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-xl border border-[#E7E3F3]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF0F0] text-[#D93D43]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="report-modal-title" className="font-display text-lg font-semibold text-[#201C2B]">
                Report {targetName}
              </h2>
              <p className="text-sm text-[#716D7D]">
                Private report · {targetType}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <fieldset>
            <legend className="text-sm font-semibold text-[#201C2B] mb-2">
              What happened?
            </legend>
            <div className="space-y-2">
              {REASONS.map((option) => (
                <label
                  key={option}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                    reason === option
                      ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#201C2B] font-medium'
                      : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === option}
                    onChange={() => setReason(option)}
                    className="h-4 w-4 accent-[#6C4CF1]"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="report-details" className="block text-sm font-semibold text-[#201C2B] mb-1.5">
              Anything else we should know? (optional)
            </label>
            <textarea
              id="report-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share brief context to help our safety team review quickly."
              className="w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 py-2.5 text-[15px] text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
            />
          </div>

          {onBlockAlso && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl bg-[#F8F7FC] px-3.5 py-2 text-sm text-[#201C2B]">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 accent-[#D93D43]"
              />
              <span>Also block {targetName} so they cannot contact me</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-[14px] bg-[#D93D43] px-5 py-2 text-sm font-semibold text-white hover:bg-[#BF3036]"
            >
              Submit report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
