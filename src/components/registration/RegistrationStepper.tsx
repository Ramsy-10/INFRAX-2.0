import { Check } from 'lucide-react';

export type RegistrationStage = 1 | 2 | 3 | 4 | 5;

export interface RegistrationStepDef {
  step: RegistrationStage;
  shortLabel: string;
  label: string;
}

export const REGISTRATION_STEPS: RegistrationStepDef[] = [
  { step: 1, shortLabel: 'Participant', label: 'Participant Information' },
  { step: 2, shortLabel: 'Competition', label: 'Competition Selection' },
  { step: 3, shortLabel: 'Details', label: 'Competition Details' },
  { step: 4, shortLabel: 'Review', label: 'Review & Confirmation' },
  { step: 5, shortLabel: 'Complete', label: 'Registration Successful' },
];

interface RegistrationStepperProps {
  currentStep: RegistrationStage;
  isSubmitted: boolean;
  onSelectStep: (step: RegistrationStage) => void;
}

export function RegistrationStepper({
  currentStep,
  isSubmitted,
  onSelectStep,
}: RegistrationStepperProps) {
  const activeStepDef =
    REGISTRATION_STEPS.find((item) => item.step === currentStep) ??
    REGISTRATION_STEPS[0];

  return (
    <nav aria-label="Registration progress" className="mt-7">
      {/* Compact summary row on mobile/small viewports */}
      <div className="mb-3 flex items-center justify-between gap-3 sm:hidden">
        <span className="font-sans text-xs font-semibold text-[#F4F5F0]">
          Step {currentStep} of 5 ·{' '}
          <span className="text-[#AEDD00]">{activeStepDef.label}</span>
        </span>
        <span className="font-display text-xs font-semibold text-[#92978F] tabular-nums">
          {Math.round((currentStep / 5) * 100)}%
        </span>
      </div>

      {/* 5-stage indicator bar */}
      <ol className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {REGISTRATION_STEPS.map((item) => {
          const isCurrent = !isSubmitted && currentStep === item.step;
          const isComplete = isSubmitted
            ? item.step <= 5
            : currentStep > item.step;
          const isFinalSuccess = isSubmitted && item.step === 5;
          const canJumpBack = !isSubmitted && item.step < currentStep;

          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                disabled={!canJumpBack}
                onClick={() => {
                  if (canJumpBack) {
                    onSelectStep(item.step);
                  }
                }}
                aria-label={`Step ${item.step}: ${item.label}`}
                aria-current={
                  isCurrent || isFinalSuccess ? 'step' : undefined
                }
                className={`flex h-full min-h-[42px] w-full flex-col items-center justify-center rounded-lg border px-1.5 py-2 text-center transition-colors duration-150 sm:items-stretch sm:justify-between sm:px-3.5 sm:py-3 sm:text-left ${
                  isCurrent || isFinalSuccess
                    ? 'border-[#AEDD00] bg-[#151715]'
                    : isComplete
                      ? 'border-[#F4F5F0]/20 bg-[#151715] hover:border-[#AEDD00]/55 hover:bg-[#1B1E1B]'
                      : 'cursor-default border-[#F4F5F0]/[0.07] bg-[#0F110F] opacity-60'
                }`}
              >
                <div className="flex items-center justify-center gap-1 sm:justify-between sm:gap-1.5">
                  <span
                    className={`font-display text-xs font-bold tabular-nums sm:text-[11px] ${
                      isCurrent || isFinalSuccess || isComplete
                        ? 'text-[#AEDD00]'
                        : 'text-[#92978F]'
                    }`}
                  >
                    {String(item.step).padStart(2, '0')}
                  </span>

                  {isComplete && !isCurrent ? (
                    <span
                      aria-label="Completed"
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#AEDD00]/15 text-[#AEDD00]"
                    >
                      <Check className="h-2.5 w-2.5 stroke-[2.75]" />
                    </span>
                  ) : isCurrent ? (
                    <span className="hidden font-sans text-[10px] font-semibold text-[#AEDD00] md:inline">
                      Current
                    </span>
                  ) : null}
                </div>

                <span
                  className={`mt-1.5 hidden font-sans text-xs font-semibold leading-snug sm:block ${
                    isCurrent || isFinalSuccess || isComplete
                      ? 'text-[#F4F5F0]'
                      : 'text-[#92978F]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
