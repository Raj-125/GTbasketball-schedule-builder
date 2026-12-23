import { useState } from 'react';
import { logoUrl, monogram } from '../utils/teamLogo';

export default function TeamLogo({ name, size = 18, className = '' }) {
  const url = logoUrl(name);
  const [broken, setBroken] = useState(false);

  const style = {
    width: size,
    height: size,
    minWidth: size,
    minHeight: size,
    fontSize: Math.max(8, Math.round(size * 0.42)),
  };

  if (!url || broken) {
    return (
      <span
        className={`team-logo team-logo-fallback ${className}`}
        style={style}
        aria-hidden="true"
      >
        {monogram(name)}
      </span>
    );
  }

  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
      className={`team-logo ${className}`}
      style={style}
    />
  );
}
