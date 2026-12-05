import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import type { ClosureValidationStatus } from '../types/closure';
import type { TxValidationSummary } from '../utils/txPowerValidation';
import { ValidationStatusBadge } from './ValidationStatusBadge';

interface ValidationNotificationPanelProps {
  validation: TxValidationSummary;
  savedStatus?: ClosureValidationStatus;
  sideALabel?: string;
  sideBLabel?: string;
  onFocusCoreRow?: (coreNumber: number) => void;
}

export const ValidationNotificationPanel: React.FC<ValidationNotificationPanelProps> = ({
  validation,
  savedStatus,
  sideALabel = 'Site A',
  sideBLabel = 'Site B',
  onFocusCoreRow,
}) => {
  const displayStatus: ClosureValidationStatus =
    savedStatus === 'NEEDS REVIEW' && validation.status !== 'VALID'
      ? 'NEEDS REVIEW'
      : validation.status;

  const containerStyle =
    validation.status === 'ERROR'
      ? 'bg-red-50/70 border-red-200'
      : validation.status === 'INCOMPLETE'
        ? 'bg-amber-50/70 border-amber-200'
        : 'bg-green-50/70 border-green-200';

  const headerTextStyle =
    validation.status === 'ERROR'
      ? 'text-red-950'
      : validation.status === 'INCOMPLETE'
        ? 'text-amber-950'
        : 'text-green-950';

  return (
    <section
      aria-label="Notification Engine Validasi TX, RX, dan Power"
      data-testid="tx-notification-engine"
      className={`border rounded-xl p-4 md:p-5 space-y-4 ${containerStyle}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {validation.status === 'ERROR' ? (
            <AlertOctagon className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          ) : validation.status === 'INCOMPLETE' ? (
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0 mt-0.5" />
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-sm font-bold ${headerTextStyle}`}>
                {validation.headline}
              </h2>
              <ValidationStatusBadge status={displayStatus} />
            </div>
            <p className="text-xs text-slate-700 mt-1">{validation.detail}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-700">
          {validation.errorCount > 0 && (
            <span className="font-bold text-red-800">{validation.errorCount} Error</span>
          )}
          {validation.warningCount > 0 && (
            <span className="font-bold text-amber-800">{validation.warningCount} Warning</span>
          )}
          {validation.status === 'VALID' && (
            <span className="font-bold text-green-800">
              {validation.validatedCoreCount} Core Valid
            </span>
          )}
        </div>
      </div>

      {validation.issues.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
          {validation.issues.map((issue) => (
            <div
              key={issue.id}
              data-testid={`validation-issue-core-${issue.coreNumber}`}
              className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold uppercase rounded border ${
                      issue.severity === 'ERROR'
                        ? 'bg-red-50 text-red-800 border-red-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <ShieldAlert className="w-3 h-3" />
                    {issue.severity}
                  </span>
                  <span className="text-xs font-semibold text-slate-900">{issue.message}</span>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <div>
                    <dt className="inline font-semibold text-slate-500">Area: </dt>
                    <dd className="inline text-slate-900 font-medium">{issue.area}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">Lokasi: </dt>
                    <dd className="inline text-slate-900 font-medium">{issue.location}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">Tube: </dt>
                    <dd className="inline text-slate-900 font-medium">{issue.tubeLabel}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">Nomor Core: </dt>
                    <dd className="inline font-mono font-bold text-slate-900 tabular-nums">
                      Core {issue.coreNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">ID Jalur: </dt>
                    <dd className="inline font-mono text-slate-900">
                      {issue.servicePairId || 'Belum diisi'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">Keterangan: </dt>
                    <dd className="inline text-slate-900 font-medium">
                      {issue.serviceDescription || 'Kosong'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">
                      TX {sideALabel.trim() || 'Site A'}:{' '}
                    </dt>
                    <dd
                      className={`inline font-semibold ${
                        issue.txSiteA ? 'text-green-700' : 'text-slate-500'
                      }`}
                    >
                      {issue.txSiteA ? 'Aktif' : 'Tidak aktif'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-500">
                      TX {sideBLabel.trim() || 'Site B'}:{' '}
                    </dt>
                    <dd
                      className={`inline font-semibold ${
                        issue.txSiteB ? 'text-green-700' : 'text-slate-500'
                      }`}
                    >
                      {issue.txSiteB ? 'Aktif' : 'Tidak aktif'}
                    </dd>
                  </div>
                </dl>
              </div>

              {onFocusCoreRow && issue.coreNumber > 0 && (
                <button
                  type="button"
                  onClick={() => onFocusCoreRow(issue.coreNumber)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
                >
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  Buka Baris Core {issue.coreNumber}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
