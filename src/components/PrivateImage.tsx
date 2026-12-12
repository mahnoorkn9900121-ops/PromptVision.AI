import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { fetchPrivateImageBlobUrl } from '../lib/api';

interface PrivateImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
}

export const PrivateImage: React.FC<PrivateImageProps> = ({ src, alt, className, ...rest }) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(src.startsWith('/api/images/') ? '' : src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!src) {
      setResolvedSrc('');
      return;
    }

    if (!src.startsWith('/api/images/')) {
      setResolvedSrc(src);
      setFailed(false);
      return;
    }

    fetchPrivateImageBlobUrl(src)
      .then((blobUrl) => {
        if (!active) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        objectUrl = blobUrl;
        setResolvedSrc(blobUrl);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  if (failed || !resolvedSrc) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-900 text-slate-500 ${className || ''}`}>
        <ImageIcon className="h-6 w-6 opacity-50" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      {...rest}
    />
  );
};
