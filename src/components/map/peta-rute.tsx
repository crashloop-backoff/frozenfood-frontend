'use client';

import dynamic from 'next/dynamic';
import type { PetaRuteProps } from './peta-rute-inner';
import { useIsClientMounted } from './use-client-mounted';

function PetaRuteLoading({
  className = 'h-full w-full',
}: {
  className?: string;
}) {
  return (
    <div
      className={`${className} rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] animate-pulse flex items-center justify-center text-xs font-semibold text-[#4B5068]`}
    >
      Memuat peta rute...
    </div>
  );
}

const PetaRuteDynamic = dynamic(() => import('./peta-rute-inner'), {
  ssr: false,
  loading: () => <PetaRuteLoading />,
});

export type { PetaRuteProps };

export function PetaRute({
  className = 'h-[420px] w-full',
  ...rest
}: PetaRuteProps) {
  const isClientMounted = useIsClientMounted();

  return (
    <div className={className}>
      {isClientMounted ? (
        <PetaRuteDynamic {...rest} className="h-full w-full" />
      ) : (
        <PetaRuteLoading className="h-full w-full" />
      )}
    </div>
  );
}

export default PetaRute;
