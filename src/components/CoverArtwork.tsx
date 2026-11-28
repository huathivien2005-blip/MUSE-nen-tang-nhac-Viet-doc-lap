import React, { useState } from 'react';
import { generateSvgArtworkUrl } from '../utils/coverArt';

interface CoverArtworkProps {
  src?: string;
  seed: string;
  title: string;
  className?: string;
}

export const CoverArtwork: React.FC<CoverArtworkProps> = ({
  src,
  seed,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);
  const fallbackUri = generateSvgArtworkUrl(seed || title, title);
  const effectiveSrc = !failed && src ? src : fallbackUri;

  return (
    <img
      src={effectiveSrc}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
