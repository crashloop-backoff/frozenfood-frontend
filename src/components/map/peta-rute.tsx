'use client';

import dynamic from 'next/dynamic';
import type { PetaRuteProps } from './peta-rute-inner';

const PetaRuteDynamic = dynamic(() => import('./peta-rute-inner'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] animate-pulse flex items-center justify-center text-xs font-semibold text-[#4B5068]">
      Memuat peta rute...
    </div>
  ),
});

export type { PetaRuteProps };

export function PetaRute({
  className = 'h-[420px] w-full',
  ...rest
}: PetaRuteProps) {
  return (
    <div className={className}>
      <PetaRuteDynamic {...rest} className="h-full w-full" />
    </div>
  );
}

export default PetaRute;
