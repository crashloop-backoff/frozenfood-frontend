'use client';

import React from 'react';
import { Check } from 'lucide-react';

export type CheckoutStepId = 1 | 2 | 3 | 4;

export interface CheckoutStepperItem {
  id: CheckoutStepId;
  label: string;
  done: boolean;
  accessible: boolean;
}

interface CheckoutStepperProps {
  activeStep: CheckoutStepId;
  steps: CheckoutStepperItem[];
  onSelectStep: (step: CheckoutStepId) => void;
}

export function CheckoutStepper({
  activeStep,
  steps,
  onSelectStep,
}: CheckoutStepperProps) {
  return (
    <nav aria-label="Langkah checkout" className="mb-6">
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {steps.map((step) => {
          const isActive = step.id === activeStep;
          const isDone = step.done && !isActive;

          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                disabled={!step.accessible}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => onSelectStep(step.id)}
                className={`w-full min-h-[48px] px-3 py-2.5 rounded-[12px] border text-left flex items-center gap-2.5 transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)] ${
                  isActive
                    ? 'bg-[var(--ff-primary)] border-[var(--ff-primary)] text-white cursor-pointer'
                    : isDone
                      ? 'bg-[#ECFDF5] border-[#159A68]/35 text-[#0F5132] hover:border-[#159A68] cursor-pointer'
                      : step.accessible
                        ? 'bg-[var(--ff-surface)] border-[var(--ff-border)] text-[var(--ff-text-primary)] hover:border-[var(--ff-primary)] cursor-pointer'
                        : 'bg-[var(--ff-bg)] border-[var(--ff-border)] text-[var(--ff-text-tertiary)] opacity-75 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    isActive
                      ? 'bg-white text-[var(--ff-primary)]'
                      : isDone
                        ? 'bg-[var(--ff-success)] text-white'
                        : 'bg-[var(--ff-border)] text-[var(--ff-text-secondary)]'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    step.id
                  )}
                </span>
                <span className="text-xs sm:text-sm font-semibold leading-tight truncate">
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
