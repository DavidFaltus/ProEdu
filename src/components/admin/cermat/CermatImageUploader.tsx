import React, { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ALLOWED_CERMAT_IMAGE_TYPES,
  uploadCermatTestImage,
  validateCermatImageFile,
} from '../../../services/cermatTestService';
import { sanitizeSafeUrl } from '../../../utils/svgUtils';

export interface CermatImageUploaderProps {
  value?: string;
  onChange: (nextUrl: string | undefined) => void;
  scope: 'question' | 'context';
  itemId?: string;
  label?: string;
}

const ACCEPT_ATTR = ALLOWED_CERMAT_IMAGE_TYPES.join(',');

export const CermatImageUploader: React.FC<CermatImageUploaderProps> = ({
  value,
  onChange,
  scope,
  itemId,
  label = 'Fotka / obrázek (volitelné)',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const safePreviewUrl = value ? sanitizeSafeUrl(value) : null;

  const processFile = async (file: File | null | undefined) => {
    if (!file || uploading) return;
    const check = validateCermatImageFile(file);
    if (!check.ok) {
      toast.error(check.error || 'Neplatný soubor obrázku.');
      return;
    }

    setUploading(true);
    try {
      const downloadUrl = await uploadCermatTestImage(file, { scope, itemId });
      onChange(downloadUrl);
      toast.success('Fotka byla úspěšně nahrána.');
    } catch (err: unknown) {
      console.error('Chyba při nahrávání fotky do CERMAT testu:', err);
      toast.error(
        err instanceof Error ? err.message : 'Fotku se nepodařilo nahrát. Zkuste to prosím znovu.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void processFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    void processFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void processFile(file);
          return;
        }
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-gray-700">{label}</label>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        onChange={handleInputChange}
        className="hidden"
        aria-label={label}
      />

      {safePreviewUrl ? (
        <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-2.5">
          <img
            src={safePreviewUrl}
            alt="Nahraný obrázek"
            className="w-16 h-16 rounded-lg object-cover border border-gray-200 bg-[#FAF6EE] shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="w-3.5 h-3.5 shrink-0"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span>Fotka je nahrána</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-[11px] font-bold text-gray-700 cursor-pointer disabled:opacity-50"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="w-3.5 h-3.5"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" x2="12" y1="3" y2="15" />
                </svg>
                <span>{uploading ? 'Nahrávám...' : 'Změnit fotku'}</span>
              </button>

              <button
                type="button"
                disabled={uploading}
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 cursor-pointer disabled:opacity-50"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="w-3.5 h-3.5"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                </svg>
                <span>Odstranit</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (!uploading) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onPaste={handlePaste}
          className={`flex items-center gap-3 rounded-xl border-2 border-dashed px-3.5 py-2.5 transition-colors cursor-pointer ${
            isDragging
              ? 'border-[#2B44B8] bg-[#EEF2FF]/70'
              : 'border-gray-300 bg-white hover:border-[#2B44B8]/60 hover:bg-gray-50/70'
          } ${uploading ? 'opacity-60 pointer-events-none' : ''}`}
        >
          <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] text-[#2B44B8] flex items-center justify-center shrink-0">
            {uploading ? (
              <span
                className="w-4 h-4 border-2 border-[#2B44B8] border-t-transparent rounded-full animate-spin"
                aria-hidden="true"
              />
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="w-5 h-5"
              >
                <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                <circle cx="9" cy="9" r="2" />
                <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
              </svg>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-gray-800">
              {uploading ? 'Nahrávám fotku...' : 'Vybrat fotku nebo přetáhnout sem'}
            </div>
            <p className="text-[11px] text-gray-500">
              JPG, PNG, WebP nebo GIF (max. 10 MB) · lze i vložit přes Ctrl+V
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
