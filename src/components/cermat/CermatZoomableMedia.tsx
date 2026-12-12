import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ZoomIn, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface CermatLightboxProps {
  open: boolean;
  onClose: () => void;
  imageUrl?: string | null;
  sanitizedSvg?: string | null;
  alt?: string;
  caption?: string;
}

export const CermatLightbox: React.FC<CermatLightboxProps> = ({
  open,
  onClose,
  imageUrl,
  sanitizedSvg,
  alt = 'Zvětšený obrázek',
  caption,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-8 animate-in fade-in duration-150 cursor-zoom-out"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Zavřít náhled"
        title="Zavřít (Esc)"
        className="fixed top-4 right-4 z-[101] w-10 h-10 rounded-full bg-white/95 hover:bg-white text-[#1E1B18] shadow-lg flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
      >
        <X size={20} />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-[94vw] max-h-[88vh] flex flex-col items-center gap-3 cursor-default"
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt={alt}
            className="max-w-[94vw] max-h-[84vh] w-auto h-auto object-contain rounded-xl bg-white p-2 shadow-2xl"
          />
        )}

        {!imageUrl && sanitizedSvg && (
          <div className="w-[min(92vw,960px)] max-h-[84vh] overflow-auto rounded-2xl bg-white p-4 sm:p-6 shadow-2xl">
            <div
              className="w-full [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
            />
          </div>
        )}

        {caption && (
          <p className="text-xs sm:text-sm font-semibold text-white/90 text-center max-w-2xl px-3">
            {caption}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};

export interface CermatZoomableMediaProps {
  imageUrl?: string | null;
  sanitizedSvg?: string | null;
  alt?: string;
  caption?: string;
  className?: string;
  children: React.ReactNode;
}

export const CermatZoomableMedia: React.FC<CermatZoomableMediaProps> = ({
  imageUrl,
  sanitizedSvg,
  alt = 'Obrázek k úloze',
  caption,
  className,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div
        onClick={() => setIsOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        title="Kliknutím přiblížíš obrázek"
        aria-label={`Přiblížit: ${alt}`}
        className={cn('relative group cursor-zoom-in', className)}
      >
        {children}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(true);
          }}
          title="Přiblížit obrázek"
          aria-label={`Přiblížit: ${alt}`}
          className="absolute top-2 right-2 z-10 w-7 h-7 rounded-lg bg-white/90 hover:bg-white text-gray-600 hover:text-[#1E1B18] border border-gray-200/90 shadow-xs flex items-center justify-center transition-all group-hover:scale-105 cursor-pointer"
        >
          <ZoomIn size={15} />
        </button>
      </div>

      <CermatLightbox
        open={isOpen}
        onClose={() => setIsOpen(false)}
        imageUrl={imageUrl}
        sanitizedSvg={sanitizedSvg}
        alt={alt}
        caption={caption}
      />
    </>
  );
};

export default CermatZoomableMedia;
