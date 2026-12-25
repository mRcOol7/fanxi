"use client";

import { useEffect, useState } from "react";

interface OptionalAssetImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function OptionalAssetImage({ src, alt, className }: OptionalAssetImageProps) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const probe = new window.Image();
    probe.onload = () => {
      if (active) setLoaded(true);
    };
    probe.onerror = () => {
      if (active) setLoaded(false);
    };
    probe.src = src;

    return () => {
      active = false;
    };
  }, [src]);

  if (!loaded) return null;

  return <img src={src} alt={alt} className={className} />;
}
