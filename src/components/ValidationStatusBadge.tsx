import React from 'react';
import type { ClosureValidationStatus } from '../types/closure';

interface ValidationStatusBadgeProps {
  status?: ClosureValidationStatus;
}

const STATUS_STYLE_MAP: Record<ClosureValidationStatus, string> = {
  VALID: 'bg-green-50 text-green-900 border-green-300',
  INCOMPLETE: 'bg-amber-50 text-amber-900 border-amber-300',
  'NEEDS REVIEW': 'bg-orange-50 text-orange-900 border-orange-300',
  ERROR: 'bg-red-50 text-red-900 border-red-300',
};

export const ValidationStatusBadge: React.FC<ValidationStatusBadgeProps> = ({ status }) => {
  if (!status) return null;
  return (
    <span
      data-testid="closure-validation-status-badge"
      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase rounded-md border whitespace-nowrap shrink-0 ${STATUS_STYLE_MAP[status]}`}
    >
      {status}
    </span>
  );
};
