import React from 'react';
import { RaportSettings } from '../../types';

interface RaportWatermarkProps {
  settings: RaportSettings;
}

export const RaportWatermark: React.FC<RaportWatermarkProps> = ({ settings }) => {
  if (settings.showWatermark === false) {
    return null;
  }

  const logoSrc = settings.logoUrl || '/logo-alhikmah.svg';

  return (
    <div
      aria-hidden="true"
      className="raport-watermark pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <img
        src={logoSrc}
        alt=""
        style={{ opacity: 0.1 }}
        className="w-[320px] h-[320px] sm:w-[360px] sm:h-[360px] print:w-[95mm] print:h-[95mm] object-contain"
      />
    </div>
  );
};
