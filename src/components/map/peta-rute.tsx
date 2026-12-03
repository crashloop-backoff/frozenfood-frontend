'use client';

import dynamic from 'next/dynamic';
import type { PetaRuteProps } from './peta-rute-inner';
import { useIsClientMounted } from './use-client-mounted';

function PetaRuteLoading({
  className = 'h-[420px] w-full',
}: {
  className?: string;
}) {
  return (
    <div
      className={`${className} rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] animate-pulse flex items-center justify-center text-xs font-semibold text-[#77788A]`}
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

export function PetaRute(props: PetaRuteProps) {
  const isClientMounted = useIsClientMounted();

  if (!isClientMounted) {
    return <PetaRuteLoading className={props.className} />;
  }

  return <PetaRuteDynamic {...props} />;
}

export default PetaRute;
