import React, { useMemo, useState } from 'react';
import type { CermatFootnote } from '../../types/cermat';
import { MathRenderer } from '../common/MathRenderer';
import { sanitizeSafeUrl, sanitizeSvg } from '../../utils/svgUtils';
import { CermatLightbox, CermatZoomableMedia } from './CermatZoomableMedia';

export interface CermatContentRendererProps {
  html?: string;
  text?: string;
  svgMarkup?: string;
  imageUrl?: string;
  imageCaption?: string;
  isIllustrativeImage?: boolean;
  footnotes?: CermatFootnote[];
  className?: string;
  inline?: boolean;
}

const RICH_CONTENT_CLASSES = [
  'text-[#1E1B18] leading-relaxed',
  // Clear visible underline for ČJ highlighted words & phrases
  '[&_u]:underline [&_u]:decoration-2 [&_u]:decoration-[#1E1B18] [&_u]:underline-offset-[4px] [&_u]:font-medium',
  // Strong & emphasis styling
  '[&_strong]:font-bold [&_strong]:text-[#1E1B18]',
  '[&_em]:italic',
  // Subscripts & superscripts
  '[&_sub]:text-[0.75em] [&_sup]:text-[0.75em]',
  // Structured tables
  '[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm [&_table]:my-2',
  '[&_th]:border [&_th]:border-[#E5DDD0] [&_th]:bg-[#FAF6EE] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-bold [&_th]:text-[#1E1B18]',
  '[&_td]:border [&_td]:border-[#E5DDD0] [&_td]:bg-white [&_td]:px-3 [&_td]:py-2 [&_td]:align-top',
  // Blockquotes & lists
  '[&_blockquote]:border-l-4 [&_blockquote]:border-[#2B44B8]/40 [&_blockquote]:bg-[#FAF6EE]/80 [&_blockquote]:pl-4 [&_blockquote]:pr-3 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:rounded-r-xl [&_blockquote]:text-[#3B352E]',
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_li]:my-1',
  '[&_img]:cursor-zoom-in [&_img]:rounded-xl',
].join(' ');

export const CermatContentRenderer: React.FC<CermatContentRendererProps> = ({
  html,
  text,
  svgMarkup,
  imageUrl,
  imageCaption,
  isIllustrativeImage = false,
  footnotes,
  className = '',
  inline = false,
}) => {
  const [inlineZoomImg, setInlineZoomImg] = useState<{ src: string; alt?: string } | null>(null);

  const handleRichContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === 'IMG') {
      const imgEl = target as HTMLImageElement;
      const safeSrc = sanitizeSafeUrl(imgEl.getAttribute('src') || imgEl.src);
      if (safeSrc) {
        setInlineZoomImg({ src: safeSrc, alt: imgEl.alt || 'Obrázek k úloze' });
      }
    }
  };
  const sanitizedSvg = useMemo(
    () => (svgMarkup ? sanitizeSvg(svgMarkup) : ''),
    [svgMarkup]
  );

  const safeImageUrl = useMemo(
    () => (imageUrl ? sanitizeSafeUrl(imageUrl) : null),
    [imageUrl]
  );

  const hasText = typeof text === 'string' && text.trim().length > 0;
  const hasHtml = typeof html === 'string' && html.trim().length > 0;
  const showBothTextAndHtml = hasText && hasHtml && text.trim() !== html.trim();

  if (inline) {
    const inlineContent = hasHtml ? html : hasText ? text : '';
    if (!inlineContent) return null;
    return (
      <span className={`${RICH_CONTENT_CLASSES} ${className}`}>
        <MathRenderer content={inlineContent} inline />
      </span>
    );
  }

  const hasVisual = Boolean(sanitizedSvg || safeImageUrl);
  const hasFootnotes = Array.isArray(footnotes) && footnotes.length > 0;

  if (!hasText && !hasHtml && !hasVisual && !hasFootnotes) {
    return null;
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {hasText && (
        <div className={RICH_CONTENT_CLASSES} onClick={handleRichContentClick}>
          <MathRenderer content={text} />
        </div>
      )}

      {hasHtml && (!hasText || showBothTextAndHtml) && (
        <div className={RICH_CONTENT_CLASSES} onClick={handleRichContentClick}>
          <MathRenderer content={html} />
        </div>
      )}

      {hasVisual && (
        <figure className="my-3 flex flex-col items-center">
          {sanitizedSvg && (
            <CermatZoomableMedia
              sanitizedSvg={sanitizedSvg}
              alt={imageCaption || 'Nákres k úloze'}
              caption={imageCaption}
              className="w-full max-w-full"
            >
              <div className="w-full max-w-full overflow-x-auto rounded-xl border border-[#E8E1D5] bg-white p-3 sm:p-4 shadow-xs">
                <div
                  className="w-full max-w-[540px] mx-auto [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
                />
              </div>
            </CermatZoomableMedia>
          )}

          {safeImageUrl && (
            <div className="w-full flex justify-center">
              <CermatZoomableMedia
                imageUrl={safeImageUrl}
                alt={imageCaption || 'Obrázek k úloze'}
                caption={imageCaption}
                className="inline-block max-w-full"
              >
                <img
                  src={safeImageUrl}
                  alt={imageCaption || 'Obrázek k úloze'}
                  loading="lazy"
                  className="max-w-full h-auto max-h-[420px] rounded-xl border border-[#E8E1D5] bg-white p-2 object-contain shadow-xs block"
                />
              </CermatZoomableMedia>
            </div>
          )}

          {(imageCaption || isIllustrativeImage) && (
            <figcaption className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-xs text-[#5c554e]">
              {imageCaption && (
                <span className="font-medium">
                  <MathRenderer content={imageCaption} inline />
                </span>
              )}
              {isIllustrativeImage && (
                <span className="italic text-[#6E665E]">
                  Obrázek je pouze ilustrativní.
                </span>
              )}
            </figcaption>
          )}
        </figure>
      )}

      {hasFootnotes && (
        <div className="mt-4 pt-3 border-t border-[#E8E1D5] space-y-1.5 text-xs text-[#5c554e]">
          {footnotes.map((fn, idx) => (
            <div key={`${fn.marker}-${idx}`} className="flex items-start gap-1.5 leading-relaxed">
              <span className="font-bold text-[#1E1B18] shrink-0">{fn.marker}</span>
              <span className={RICH_CONTENT_CLASSES}>
                <MathRenderer content={fn.text} inline />
              </span>
            </div>
          ))}
        </div>
      )}
      <CermatLightbox
        open={Boolean(inlineZoomImg)}
        onClose={() => setInlineZoomImg(null)}
        imageUrl={inlineZoomImg?.src}
        alt={inlineZoomImg?.alt}
      />
    </div>
  );
};

export default CermatContentRenderer;
