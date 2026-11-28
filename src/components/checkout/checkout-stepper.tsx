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
                className={`w-full min-h-[48px] px-3 py-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                  isActive
                    ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-sm shadow-[#4737FF]/25 cursor-pointer'
                    : isDone
                      ? 'bg-[#ECFDF5] border-[#159A68]/35 text-[#0F5132] hover:border-[#159A68] cursor-pointer'
                      : step.accessible
                        ? 'bg-white border-[#E6E8F0] text-[#171725] hover:border-[#4737FF] cursor-pointer'
                        : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#5F6479] opacity-75 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white text-[#4737FF]'
                      : isDone
                        ? 'bg-[#159A68] text-white'
                        : 'bg-[#E6E8F0] text-[#4B5068]'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    step.id
                  )}
                </span>
                <span className="text-xs sm:text-sm font-bold leading-tight truncate">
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
