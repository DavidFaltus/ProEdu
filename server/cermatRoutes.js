/**
 * Express / Firebase Cloud Functions routes and strict server-side validators
 * for CERMAT entrance exam tests (`cermatTests`) and math formula sheets (`cermatFormulas`).
 *
 * Security invariants:
 * - Public read endpoints (`GET /api/cermat-tests`, `GET /api/cermat-tests/:testId`,
 *   `GET /api/cermat-formulas`) strictly filter `isPublic === true && isHidden !== true`
 *   for non-teachers (guests & students).
 * - Admin write/read endpoints (`/api/admin/cermat-*`) require verified Firebase ID token
 *   AND teacher role (`requireAuth` + `requireTeacher`) — NEVER email-based checks.
 * - All incoming payloads are strictly validated and schema-whitelisted before writing to Firestore.
 */

import crypto from 'node:crypto';
import { sanitizeHttpUrl, sanitizeSvg } from './utils/svgSanitizer.js';
import {
  deriveQuestionStatus,
  evaluateCermatTest,
  stripAnswersForHiddenResultsTest,
  stripHiddenAttemptForStudent,
} from './utils/cermatEvaluator.js';

const COLLECTION_TESTS = 'cermatTests';
const COLLECTION_FORMULAS = 'cermatFormulas';
const COLLECTION_CONFIG = 'cermatConfig';
const COLLECTION_ATTEMPTS = 'cermatTestAttempts';
const COLLECTION_IMAGES = 'cermatTestImages';
const COLLECTION_USERS = 'users';
const DOC_FORMULAS_MATH = 'math';
const DOC_CONFIG_CATALOG = 'catalog';

const MAX_CERMAT_IMAGE_BINARY_BYTES = 700 * 1024; // 700 KB binary -> safely under 1 MiB Firestore doc limit
const ALLOWED_RASTER_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const SAFE_CERMAT_IMAGE_ID_RE = /^[A-Za-z0-9_-]{8,120}$/;
const SAFE_CERMAT_IMAGE_PATH_RE = /^\/api\/cermat-images\/[A-Za-z0-9_-]{8,120}$/;

const VALID_SUBJECTS = new Set(['cj', 'ma']);
const VALID_OPTION_KEYS = new Set(['A', 'B', 'C', 'D', 'E']);
const VALID_QUESTION_TYPES = new Set([
  'single_choice',
  'true_false_group',
  'matching',
  'ordering',
  'short_text_input',
  'open_math_step_by_step',
  'geometry_construction',
]);

const MAX_TEST_SERIALIZED_BYTES = 950 * 1024; // Keep safely below Firestore 1 MiB document limit
const MAX_FORMULAS_SERIALIZED_BYTES = 500 * 1024;
const MAX_SVG_BYTES = 200 * 1024;
const MAX_SEED_TESTS_BATCH = 50;

const DOC_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function generateCermatShareToken() {
  return crypto.randomBytes(18).toString('base64url');
}

export function isValidCermatShareToken(value) {
  return typeof value === 'string' && SHARE_TOKEN_RE.test(value.trim());
}

function timingSafeTokenEqual(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(provided.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Dangerous HTML/SVG patterns rejected outright on server writes
const DANGEROUS_TAG_RE =
  /<\s*\/?\s*(?:script|iframe|frame|frameset|object|embed|applet|meta|link|base|style|foreignobject|handler|listener|animate|set|animatemotion|animatetransform|animatecolor)\b/i;
const INLINE_TAG_EVENT_HANDLER_RE =
  /<\s*[a-z][a-z0-9:-]*(?:\s[^<>]*?)?\s+on[a-z]{2,}\s*=/i;
const KNOWN_EVENT_HANDLER_RE =
  /\bon(?:abort|activate|afterprint|animationend|animationiteration|animationstart|auxclick|beforeprint|beforeunload|begin|blur|canplay|change|click|contextmenu|copy|cut|dblclick|drag|dragend|dragenter|dragleave|dragover|dragstart|drop|durationchange|end|ended|error|focus|focusin|focusout|formdata|gotpointercapture|hashchange|input|invalid|keydown|keypress|keyup|load|loadeddata|loadedmetadata|loadstart|lostpointercapture|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pause|play|playing|pointercancel|pointerdown|pointerenter|pointerleave|pointermove|pointerout|pointerover|pointerup|popstate|progress|ratechange|repeat|reset|resize|scroll|search|seeked|seeking|select|selectionchange|slotchange|stalled|storage|submit|suspend|timeupdate|toggle|touchcancel|touchend|touchmove|touchstart|transitioncancel|transitionend|transitionrun|transitionstart|unload|volumechange|waiting|wheel)\s*=/i;
const DANGEROUS_URI_RE =
  /(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/html|image\/svg\+xml|application\/javascript)/i;
const DANGEROUS_CSS_EXPR_RE = /expression\s*\(|-moz-binding\s*:|@import\b/i;

export function isValidCermatDocId(value) {
  return typeof value === 'string' && DOC_ID_RE.test(value.trim());
}

export function hasDangerousMarkup(value) {
  if (typeof value !== 'string' || value.length === 0) return false;
  return (
    DANGEROUS_TAG_RE.test(value) ||
    INLINE_TAG_EVENT_HANDLER_RE.test(value) ||
    KNOWN_EVENT_HANDLER_RE.test(value) ||
    DANGEROUS_URI_RE.test(value) ||
    DANGEROUS_CSS_EXPR_RE.test(value)
  );
}

export function stripUndefinedDeep(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item));
  }
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (val !== undefined) {
      out[key] = stripUndefinedDeep(val);
    }
  }
  return out;
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function validateSafeString(value, fieldLabel, { required = false, maxLen = 5000, trim = true } = {}) {
  if (value === undefined || value === null) {
    if (required) {
      return { ok: false, error: `Pole „${fieldLabel}“ je povinné.` };
    }
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `Pole „${fieldLabel}“ musí být text.` };
  }
  const normalized = trim ? value.trim() : value;
  if (required && normalized.length === 0) {
    return { ok: false, error: `Pole „${fieldLabel}“ nesmí být prázdné.` };
  }
  if (normalized.length > maxLen) {
    return { ok: false, error: `Pole „${fieldLabel}“ přesahuje maximální délku ${maxLen} znaků.` };
  }
  if (hasDangerousMarkup(normalized)) {
    return { ok: false, error: `Pole „${fieldLabel}“ obsahuje nepovolený HTML nebo skriptový kód.` };
  }
  return { ok: true, value: normalized };
}

export function validateSvgString(value, fieldLabel = 'svgMarkup') {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `Pole „${fieldLabel}“ musí být řetězec SVG.` };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  if (Buffer.byteLength(trimmed, 'utf8') > MAX_SVG_BYTES) {
    return {
      ok: false,
      error: `SVG v poli „${fieldLabel}“ je příliš velké (max ${Math.round(MAX_SVG_BYTES / 1024)} KB).`,
    };
  }
  if (hasDangerousMarkup(trimmed)) {
    return {
      ok: false,
      error: `SVG v poli „${fieldLabel}“ obsahuje nepovolené prvky (např. <script>, <style> nebo event handler).`,
    };
  }
  const sanitized = sanitizeSvg(trimmed, { maxBytes: MAX_SVG_BYTES });
  if (!sanitized || !sanitized.startsWith('<svg')) {
    return {
      ok: false,
      error: `Pole „${fieldLabel}“ musí obsahovat platný kořenový element <svg>.`,
    };
  }
  return { ok: true, value: sanitized };
}

function detectRasterImageMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function validateOptionalImageUrl(value, fieldLabel) {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `Pole „${fieldLabel}“ musí být platná URL obrázku.` };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > 500000) {
    return { ok: false, error: `Pole „${fieldLabel}“ přesahuje maximální velikost.` };
  }
  if (SAFE_CERMAT_IMAGE_PATH_RE.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  const safe = sanitizeHttpUrl(trimmed, { allowDataImage: true });
  if (!safe) {
    return { ok: false, error: `Pole „${fieldLabel}“ obsahuje neplatnou nebo nepovolenou URL adresu.` };
  }
  return { ok: true, value: safe };
}

function validateNumericRecord(raw, fieldLabel, { minKey = 0, maxKey = 50, minVal = 0, maxVal = 50 } = {}) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Pole „${fieldLabel}“ musí být objekt.` };
  }
  const entries = Object.entries(raw);
  if (entries.length > 50) {
    return { ok: false, error: `Pole „${fieldLabel}“ má příliš mnoho položek.` };
  }
  const out = {};
  for (const [k, v] of entries) {
    const numKey = Number(k);
    if (!Number.isInteger(numKey) || numKey < minKey || numKey > maxKey) {
      return { ok: false, error: `Pole „${fieldLabel}“ obsahuje neplatný klíč „${k}“.` };
    }
    if (typeof v !== 'number' || !Number.isFinite(v) || v < minVal || v > maxVal) {
      return { ok: false, error: `Pole „${fieldLabel}“ obsahuje neplatnou bodovou hodnotu u klíče „${k}“.` };
    }
    out[String(numKey)] = v;
  }
  return { ok: true, value: out };
}

function validateStringArray(raw, fieldLabel, { minLen = 0, maxLen = 50, maxItemLen = 5000, nonEmptyItems = true } = {}) {
  if (!Array.isArray(raw)) {
    return { ok: false, error: `Pole „${fieldLabel}“ musí být pole.` };
  }
  if (raw.length < minLen || raw.length > maxLen) {
    return { ok: false, error: `Pole „${fieldLabel}“ musí mít mezi ${minLen} a ${maxLen} položkami.` };
  }
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const itemRes = validateSafeString(raw[i], `${fieldLabel}[${i}]`, {
      required: nonEmptyItems,
      maxLen: maxItemLen,
    });
    if (!itemRes.ok) return itemRes;
    out.push(itemRes.value ?? '');
  }
  return { ok: true, value: out };
}

export function validateCermatParentContext(raw, index = 0) {
  const prefix = `parentContexts[${index}]`;
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Výchozí kontext (${prefix}) musí být objekt.` };
  }

  const idRes = validateSafeString(raw.id, `${prefix}.id`, { required: true, maxLen: 120 });
  if (!idRes.ok) return idRes;

  const labelRes = validateSafeString(raw.label, `${prefix}.label`, { required: true, maxLen: 200 });
  if (!labelRes.ok) return labelRes;

  const titleRes = validateSafeString(raw.title, `${prefix}.title`, { required: false, maxLen: 300 });
  if (!titleRes.ok) return titleRes;

  const htmlRes = validateSafeString(raw.htmlContent, `${prefix}.htmlContent`, {
    required: false,
    maxLen: 100000,
    trim: false,
  });
  if (!htmlRes.ok) return htmlRes;

  const svgRes = validateSvgString(raw.svgMarkup, `${prefix}.svgMarkup`);
  if (!svgRes.ok) return svgRes;

  const imgRes = validateOptionalImageUrl(raw.imageUrl, `${prefix}.imageUrl`);
  if (!imgRes.ok) return imgRes;

  const captionRes = validateSafeString(raw.imageCaption, `${prefix}.imageCaption`, {
    required: false,
    maxLen: 500,
  });
  if (!captionRes.ok) return captionRes;

  if (raw.isIllustrativeImage !== undefined && typeof raw.isIllustrativeImage !== 'boolean') {
    return { ok: false, error: `Pole „${prefix}.isIllustrativeImage“ musí být boolean.` };
  }

  let footnotes;
  if (raw.footnotes !== undefined) {
    if (!Array.isArray(raw.footnotes) || raw.footnotes.length > 30) {
      return { ok: false, error: `Pole „${prefix}.footnotes“ musí být pole (max 30 poznámek).` };
    }
    footnotes = [];
    for (let i = 0; i < raw.footnotes.length; i++) {
      const fn = raw.footnotes[i];
      if (!isPlainObject(fn)) {
        return { ok: false, error: `Poznámka pod čarou ${prefix}.footnotes[${i}] musí být objekt.` };
      }
      const markerRes = validateSafeString(fn.marker, `${prefix}.footnotes[${i}].marker`, {
        required: true,
        maxLen: 32,
      });
      if (!markerRes.ok) return markerRes;
      const textRes = validateSafeString(fn.text, `${prefix}.footnotes[${i}].text`, {
        required: true,
        maxLen: 1000,
      });
      if (!textRes.ok) return textRes;
      footnotes.push({ marker: markerRes.value, text: textRes.value });
    }
  }

  if (!Array.isArray(raw.questionNumbers) || raw.questionNumbers.length > 50) {
    return { ok: false, error: `Pole „${prefix}.questionNumbers“ musí být pole čísel úloh.` };
  }
  const questionNumbers = [];
  for (let i = 0; i < raw.questionNumbers.length; i++) {
    const n = raw.questionNumbers[i];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 100) {
      return { ok: false, error: `Pole „${prefix}.questionNumbers[${i}]“ musí být celé číslo 1–100.` };
    }
    questionNumbers.push(n);
  }

  return {
    ok: true,
    value: stripUndefinedDeep({
      id: idRes.value,
      label: labelRes.value,
      title: titleRes.value || undefined,
      htmlContent: htmlRes.value || undefined,
      footnotes: footnotes && footnotes.length > 0 ? footnotes : undefined,
      svgMarkup: svgRes.value,
      imageUrl: imgRes.value,
      imageCaption: captionRes.value || undefined,
      isIllustrativeImage: raw.isIllustrativeImage,
      questionNumbers,
    }),
  };
}

export function validateCermatQuestion(raw, index = 0) {
  const prefix = `questions[${index}]`;
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Úloha (${prefix}) musí být objekt.` };
  }

  const idRes = validateSafeString(raw.id, `${prefix}.id`, { required: true, maxLen: 120 });
  if (!idRes.ok) return idRes;

  if (typeof raw.number !== 'number' || !Number.isInteger(raw.number) || raw.number < 1 || raw.number > 100) {
    return { ok: false, error: `Pole „${prefix}.number“ musí být celé číslo 1–100.` };
  }

  const displayNumberRes = validateSafeString(raw.displayNumber, `${prefix}.displayNumber`, {
    required: true,
    maxLen: 32,
  });
  if (!displayNumberRes.ok) return displayNumberRes;

  const parentContextIdRes = validateSafeString(raw.parentContextId, `${prefix}.parentContextId`, {
    required: false,
    maxLen: 120,
  });
  if (!parentContextIdRes.ok) return parentContextIdRes;

  const promptRes = validateSafeString(raw.prompt, `${prefix}.prompt`, {
    required: true,
    maxLen: 20000,
    trim: false,
  });
  if (!promptRes.ok) return promptRes;
  if (promptRes.value.trim().length === 0) {
    return { ok: false, error: `Zadání úlohy (${prefix}.prompt) nesmí být prázdné.` };
  }

  const svgRes = validateSvgString(raw.svgMarkup, `${prefix}.svgMarkup`);
  if (!svgRes.ok) return svgRes;

  const imgRes = validateOptionalImageUrl(raw.imageUrl, `${prefix}.imageUrl`);
  if (!imgRes.ok) return imgRes;

  const captionRes = validateSafeString(raw.imageCaption, `${prefix}.imageCaption`, {
    required: false,
    maxLen: 500,
  });
  if (!captionRes.ok) return captionRes;

  if (raw.isIllustrativeImage !== undefined && typeof raw.isIllustrativeImage !== 'boolean') {
    return { ok: false, error: `Pole „${prefix}.isIllustrativeImage“ musí být boolean.` };
  }

  if (typeof raw.maxPoints !== 'number' || !Number.isFinite(raw.maxPoints) || raw.maxPoints <= 0 || raw.maxPoints > 50) {
    return { ok: false, error: `Pole „${prefix}.maxPoints“ musí být kladné číslo (max 50).` };
  }

  const topicRes = validateSafeString(raw.topic, `${prefix}.topic`, { required: false, maxLen: 200 });
  if (!topicRes.ok) return topicRes;

  const hintRes = validateSafeString(raw.hint, `${prefix}.hint`, {
    required: false,
    maxLen: 5000,
    trim: false,
  });
  if (!hintRes.ok) return hintRes;

  const solutionStepsRes = validateStringArray(raw.solutionSteps ?? [], `${prefix}.solutionSteps`, {
    minLen: 0,
    maxLen: 50,
    maxItemLen: 5000,
    nonEmptyItems: false,
  });
  if (!solutionStepsRes.ok) return solutionStepsRes;

  const summaryRes = validateSafeString(raw.solutionSummary, `${prefix}.solutionSummary`, {
    required: false,
    maxLen: 5000,
  });
  if (!summaryRes.ok) return summaryRes;

  if (typeof raw.type !== 'string' || !VALID_QUESTION_TYPES.has(raw.type)) {
    return { ok: false, error: `Neplatný typ úlohy „${String(raw.type)}“ v ${prefix}.` };
  }

  const base = {
    id: idRes.value,
    number: raw.number,
    displayNumber: displayNumberRes.value,
    parentContextId: parentContextIdRes.value || undefined,
    prompt: promptRes.value,
    svgMarkup: svgRes.value,
    imageUrl: imgRes.value,
    imageCaption: captionRes.value || undefined,
    isIllustrativeImage: raw.isIllustrativeImage,
    maxPoints: raw.maxPoints,
    topic: topicRes.value || undefined,
    hint: hintRes.value && hintRes.value.trim().length > 0 ? hintRes.value : undefined,
    solutionSteps: solutionStepsRes.value,
    solutionSummary: summaryRes.value || undefined,
  };

  if (raw.type === 'single_choice') {
    if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > 5) {
      return { ok: false, error: `Úloha ${prefix} (single_choice) musí mít 2–5 možností.` };
    }
    const seenKeys = new Set();
    const options = [];
    for (let i = 0; i < raw.options.length; i++) {
      const opt = raw.options[i];
      if (!isPlainObject(opt) || typeof opt.key !== 'string' || !VALID_OPTION_KEYS.has(opt.key)) {
        return { ok: false, error: `Neplatný klíč možnosti v ${prefix}.options[${i}] (povoleno A–E).` };
      }
      if (seenKeys.has(opt.key)) {
        return { ok: false, error: `Duplicitní možnost „${opt.key}“ v ${prefix}.` };
      }
      seenKeys.add(opt.key);
      const textRes = validateSafeString(opt.text, `${prefix}.options[${i}].text`, {
        required: true,
        maxLen: 2000,
      });
      if (!textRes.ok) return textRes;
      options.push({ key: opt.key, text: textRes.value });
    }
    if (typeof raw.correctKey !== 'string' || !seenKeys.has(raw.correctKey)) {
      return { ok: false, error: `Správná odpověď „correctKey“ v ${prefix} musí odpovídat jedné z možností.` };
    }
    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'single_choice',
        options,
        correctKey: raw.correctKey,
      }),
    };
  }

  if (raw.type === 'true_false_group') {
    if (!Array.isArray(raw.statements) || raw.statements.length < 1 || raw.statements.length > 10) {
      return { ok: false, error: `Úloha ${prefix} (true_false_group) musí mít 1–10 tvrzení.` };
    }
    const statements = [];
    for (let i = 0; i < raw.statements.length; i++) {
      const st = raw.statements[i];
      if (!isPlainObject(st)) {
        return { ok: false, error: `Tvrzení ${prefix}.statements[${i}] musí být objekt.` };
      }
      const stIdRes = validateSafeString(st.id, `${prefix}.statements[${i}].id`, { required: true, maxLen: 64 });
      if (!stIdRes.ok) return stIdRes;
      const subRes = validateSafeString(st.subNumber, `${prefix}.statements[${i}].subNumber`, {
        required: true,
        maxLen: 32,
      });
      if (!subRes.ok) return subRes;
      const textRes = validateSafeString(st.text, `${prefix}.statements[${i}].text`, {
        required: true,
        maxLen: 2000,
      });
      if (!textRes.ok) return textRes;
      if (typeof st.correct !== 'boolean') {
        return { ok: false, error: `Pole „correct“ v ${prefix}.statements[${i}] musí být boolean.` };
      }
      statements.push({
        id: stIdRes.value,
        subNumber: subRes.value,
        text: textRes.value,
        correct: st.correct,
      });
    }
    if (!isPlainObject(raw.scoringRules)) {
      return { ok: false, error: `Úloha ${prefix} (true_false_group) vyžaduje scoringRules.` };
    }
    const pbcRes = validateNumericRecord(raw.scoringRules.pointsByCorrectCount, `${prefix}.scoringRules.pointsByCorrectCount`);
    if (!pbcRes.ok) return pbcRes;

    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'true_false_group',
        statements,
        scoringRules: { pointsByCorrectCount: pbcRes.value },
      }),
    };
  }

  if (raw.type === 'matching') {
    if (!Array.isArray(raw.choices) || raw.choices.length < 2 || raw.choices.length > 10) {
      return { ok: false, error: `Úloha ${prefix} (matching) musí mít 2–10 možností v nabídce.` };
    }
    const choiceKeys = new Set();
    const choices = [];
    for (let i = 0; i < raw.choices.length; i++) {
      const ch = raw.choices[i];
      if (!isPlainObject(ch)) {
        return { ok: false, error: `Nabídka ${prefix}.choices[${i}] musí být objekt.` };
      }
      const keyRes = validateSafeString(ch.key, `${prefix}.choices[${i}].key`, { required: true, maxLen: 16 });
      if (!keyRes.ok) return keyRes;
      if (choiceKeys.has(keyRes.value)) {
        return { ok: false, error: `Duplicitní klíč nabídky „${keyRes.value}“ v ${prefix}.` };
      }
      choiceKeys.add(keyRes.value);
      const textRes = validateSafeString(ch.text, `${prefix}.choices[${i}].text`, {
        required: true,
        maxLen: 2000,
      });
      if (!textRes.ok) return textRes;
      choices.push({ key: keyRes.value, text: textRes.value });
    }

    if (!Array.isArray(raw.items) || raw.items.length < 1 || raw.items.length > 15) {
      return { ok: false, error: `Úloha ${prefix} (matching) musí mít 1–15 položek k přiřazení.` };
    }
    const items = [];
    for (let i = 0; i < raw.items.length; i++) {
      const it = raw.items[i];
      if (!isPlainObject(it)) {
        return { ok: false, error: `Položka ${prefix}.items[${i}] musí být objekt.` };
      }
      const itemIdRes = validateSafeString(it.id, `${prefix}.items[${i}].id`, { required: true, maxLen: 64 });
      if (!itemIdRes.ok) return itemIdRes;
      const subRes = validateSafeString(it.subNumber, `${prefix}.items[${i}].subNumber`, {
        required: true,
        maxLen: 32,
      });
      if (!subRes.ok) return subRes;
      const itemPromptRes = validateSafeString(it.prompt, `${prefix}.items[${i}].prompt`, {
        required: true,
        maxLen: 2000,
      });
      if (!itemPromptRes.ok) return itemPromptRes;
      const correctChoiceRes = validateSafeString(it.correctChoiceKey, `${prefix}.items[${i}].correctChoiceKey`, {
        required: true,
        maxLen: 16,
      });
      if (!correctChoiceRes.ok) return correctChoiceRes;
      if (!choiceKeys.has(correctChoiceRes.value)) {
        return {
          ok: false,
          error: `Správný klíč „${correctChoiceRes.value}“ v ${prefix}.items[${i}] neexistuje v choices.`,
        };
      }
      items.push({
        id: itemIdRes.value,
        subNumber: subRes.value,
        prompt: itemPromptRes.value,
        correctChoiceKey: correctChoiceRes.value,
      });
    }

    if (typeof raw.allowDuplicateChoices !== 'boolean') {
      return { ok: false, error: `Pole „${prefix}.allowDuplicateChoices“ musí být boolean.` };
    }
    if (
      raw.pointsPerCorrect !== undefined &&
      (typeof raw.pointsPerCorrect !== 'number' || !Number.isFinite(raw.pointsPerCorrect) || raw.pointsPerCorrect <= 0 || raw.pointsPerCorrect > 20)
    ) {
      return { ok: false, error: `Pole „${prefix}.pointsPerCorrect“ musí být kladné číslo (max 20).` };
    }

    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'matching',
        choices,
        items,
        allowDuplicateChoices: raw.allowDuplicateChoices,
        pointsPerCorrect: raw.pointsPerCorrect,
      }),
    };
  }

  if (raw.type === 'ordering') {
    if (!Array.isArray(raw.blocks) || raw.blocks.length < 2 || raw.blocks.length > 12) {
      return { ok: false, error: `Úloha ${prefix} (ordering) musí mít 2–12 částí k seřazení.` };
    }
    const blockKeys = new Set();
    const blocks = [];
    for (let i = 0; i < raw.blocks.length; i++) {
      const bl = raw.blocks[i];
      if (!isPlainObject(bl)) {
        return { ok: false, error: `Blok ${prefix}.blocks[${i}] musí být objekt.` };
      }
      const keyRes = validateSafeString(bl.key, `${prefix}.blocks[${i}].key`, { required: true, maxLen: 16 });
      if (!keyRes.ok) return keyRes;
      if (blockKeys.has(keyRes.value)) {
        return { ok: false, error: `Duplicitní klíč bloku „${keyRes.value}“ v ${prefix}.` };
      }
      blockKeys.add(keyRes.value);
      const textRes = validateSafeString(bl.text, `${prefix}.blocks[${i}].text`, {
        required: true,
        maxLen: 2000,
      });
      if (!textRes.ok) return textRes;
      blocks.push({ key: keyRes.value, text: textRes.value });
    }

    if (!Array.isArray(raw.correctOrder) || raw.correctOrder.length !== blocks.length) {
      return { ok: false, error: `Pole „${prefix}.correctOrder“ musí obsahovat všechny klíče bloků.` };
    }
    const orderSet = new Set();
    const correctOrder = [];
    for (const k of raw.correctOrder) {
      if (typeof k !== 'string' || !blockKeys.has(k) || orderSet.has(k)) {
        return { ok: false, error: `Neplatná nebo duplicitní hodnota v ${prefix}.correctOrder.` };
      }
      orderSet.add(k);
      correctOrder.push(k);
    }

    let scoringRules;
    if (raw.scoringRules !== undefined) {
      if (!isPlainObject(raw.scoringRules)) {
        return { ok: false, error: `Pole „${prefix}.scoringRules“ musí být objekt.` };
      }
      if (
        typeof raw.scoringRules.fullPoints !== 'number' ||
        !Number.isFinite(raw.scoringRules.fullPoints) ||
        raw.scoringRules.fullPoints <= 0 ||
        raw.scoringRules.fullPoints > 50
      ) {
        return { ok: false, error: `Pole „${prefix}.scoringRules.fullPoints“ musí být kladné číslo (max 50).` };
      }
      let adjacentPairPoints;
      if (raw.scoringRules.adjacentPairPoints !== undefined) {
        const adjRes = validateNumericRecord(
          raw.scoringRules.adjacentPairPoints,
          `${prefix}.scoringRules.adjacentPairPoints`
        );
        if (!adjRes.ok) return adjRes;
        adjacentPairPoints = adjRes.value;
      }
      scoringRules = stripUndefinedDeep({
        fullPoints: raw.scoringRules.fullPoints,
        adjacentPairPoints,
      });
    }

    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'ordering',
        blocks,
        correctOrder,
        scoringRules,
      }),
    };
  }

  if (raw.type === 'short_text_input') {
    if (!Array.isArray(raw.fields) || raw.fields.length < 1 || raw.fields.length > 15) {
      return { ok: false, error: `Úloha ${prefix} (short_text_input) musí mít 1–15 vstupních polí.` };
    }
    const fields = [];
    for (let i = 0; i < raw.fields.length; i++) {
      const f = raw.fields[i];
      if (!isPlainObject(f)) {
        return { ok: false, error: `Pole ${prefix}.fields[${i}] musí být objekt.` };
      }
      const fIdRes = validateSafeString(f.id, `${prefix}.fields[${i}].id`, { required: true, maxLen: 64 });
      if (!fIdRes.ok) return fIdRes;
      const subRes = validateSafeString(f.subNumber, `${prefix}.fields[${i}].subNumber`, { required: false, maxLen: 32 });
      if (!subRes.ok) return subRes;
      const labelRes = validateSafeString(f.label, `${prefix}.fields[${i}].label`, { required: false, maxLen: 500 });
      if (!labelRes.ok) return labelRes;
      const prefixRes = validateSafeString(f.prefix, `${prefix}.fields[${i}].prefix`, { required: false, maxLen: 200 });
      if (!prefixRes.ok) return prefixRes;
      const suffixRes = validateSafeString(f.suffix, `${prefix}.fields[${i}].suffix`, { required: false, maxLen: 200 });
      if (!suffixRes.ok) return suffixRes;
      const placeholderRes = validateSafeString(f.placeholder, `${prefix}.fields[${i}].placeholder`, {
        required: false,
        maxLen: 200,
      });
      if (!placeholderRes.ok) return placeholderRes;
      const acceptedRes = validateStringArray(f.acceptedAnswers, `${prefix}.fields[${i}].acceptedAnswers`, {
        minLen: 1,
        maxLen: 30,
        maxItemLen: 500,
        nonEmptyItems: true,
      });
      if (!acceptedRes.ok) return acceptedRes;
      if (f.caseSensitive !== undefined && typeof f.caseSensitive !== 'boolean') {
        return { ok: false, error: `Pole „${prefix}.fields[${i}].caseSensitive“ musí být boolean.` };
      }
      if (f.evaluationMode !== 'text' && f.evaluationMode !== 'math') {
        return { ok: false, error: `Pole „${prefix}.fields[${i}].evaluationMode“ musí být 'text' nebo 'math'.` };
      }
      fields.push(
        stripUndefinedDeep({
          id: fIdRes.value,
          subNumber: subRes.value || undefined,
          label: labelRes.value || undefined,
          prefix: prefixRes.value || undefined,
          suffix: suffixRes.value || undefined,
          placeholder: placeholderRes.value || undefined,
          acceptedAnswers: acceptedRes.value,
          caseSensitive: f.caseSensitive,
          evaluationMode: f.evaluationMode,
        })
      );
    }

    if (raw.unorderedSet !== undefined && typeof raw.unorderedSet !== 'boolean') {
      return { ok: false, error: `Pole „${prefix}.unorderedSet“ musí být boolean.` };
    }
    if (raw.showMathToolbar !== undefined && typeof raw.showMathToolbar !== 'boolean') {
      return { ok: false, error: `Pole „${prefix}.showMathToolbar“ musí být boolean.` };
    }

    let scoringRules;
    if (raw.scoringRules !== undefined) {
      if (!isPlainObject(raw.scoringRules)) {
        return { ok: false, error: `Pole „${prefix}.scoringRules“ musí být objekt.` };
      }
      for (const numField of ['pointsPerCorrect', 'penaltyPerExtra', 'penaltyPerMissing']) {
        const v = raw.scoringRules[numField];
        if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 50)) {
          return { ok: false, error: `Pole „${prefix}.scoringRules.${numField}“ musí být nezáporné číslo (max 50).` };
        }
      }
      let pointsByCorrectCount;
      if (raw.scoringRules.pointsByCorrectCount !== undefined) {
        const pbcRes = validateNumericRecord(
          raw.scoringRules.pointsByCorrectCount,
          `${prefix}.scoringRules.pointsByCorrectCount`
        );
        if (!pbcRes.ok) return pbcRes;
        pointsByCorrectCount = pbcRes.value;
      }
      scoringRules = stripUndefinedDeep({
        pointsPerCorrect: raw.scoringRules.pointsPerCorrect,
        penaltyPerExtra: raw.scoringRules.penaltyPerExtra,
        penaltyPerMissing: raw.scoringRules.penaltyPerMissing,
        pointsByCorrectCount,
      });
    }

    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'short_text_input',
        fields,
        unorderedSet: raw.unorderedSet,
        showMathToolbar: raw.showMathToolbar,
        scoringRules,
      }),
    };
  }

  if (raw.type === 'open_math_step_by_step') {
    if (!Array.isArray(raw.resultFields) || raw.resultFields.length < 1 || raw.resultFields.length > 10) {
      return { ok: false, error: `Úloha ${prefix} (open_math_step_by_step) musí mít 1–10 výsledkových polí.` };
    }
    const resultFields = [];
    for (let i = 0; i < raw.resultFields.length; i++) {
      const rf = raw.resultFields[i];
      if (!isPlainObject(rf)) {
        return { ok: false, error: `Pole ${prefix}.resultFields[${i}] musí být objekt.` };
      }
      const rfIdRes = validateSafeString(rf.id, `${prefix}.resultFields[${i}].id`, { required: true, maxLen: 64 });
      if (!rfIdRes.ok) return rfIdRes;
      const labelRes = validateSafeString(rf.label, `${prefix}.resultFields[${i}].label`, {
        required: true,
        maxLen: 500,
      });
      if (!labelRes.ok) return labelRes;
      const acceptedRes = validateStringArray(rf.acceptedAnswers, `${prefix}.resultFields[${i}].acceptedAnswers`, {
        minLen: 1,
        maxLen: 30,
        maxItemLen: 500,
        nonEmptyItems: true,
      });
      if (!acceptedRes.ok) return acceptedRes;
      const unitRes = validateSafeString(rf.unit, `${prefix}.resultFields[${i}].unit`, { required: false, maxLen: 64 });
      if (!unitRes.ok) return unitRes;
      if (rf.evaluationMode !== undefined && rf.evaluationMode !== 'math' && rf.evaluationMode !== 'text') {
        return { ok: false, error: `Pole „${prefix}.resultFields[${i}].evaluationMode“ musí být 'math' nebo 'text'.` };
      }
      resultFields.push(
        stripUndefinedDeep({
          id: rfIdRes.value,
          label: labelRes.value,
          acceptedAnswers: acceptedRes.value,
          unit: unitRes.value || undefined,
          evaluationMode: rf.evaluationMode,
        })
      );
    }

    let intermediateChecks;
    if (raw.intermediateChecks !== undefined) {
      if (!Array.isArray(raw.intermediateChecks) || raw.intermediateChecks.length > 10) {
        return { ok: false, error: `Pole „${prefix}.intermediateChecks“ musí být pole (max 10 položek).` };
      }
      intermediateChecks = [];
      for (let i = 0; i < raw.intermediateChecks.length; i++) {
        const ic = raw.intermediateChecks[i];
        if (!isPlainObject(ic)) {
          return { ok: false, error: `Mezivýpočet ${prefix}.intermediateChecks[${i}] musí být objekt.` };
        }
        const icIdRes = validateSafeString(ic.id, `${prefix}.intermediateChecks[${i}].id`, {
          required: true,
          maxLen: 64,
        });
        if (!icIdRes.ok) return icIdRes;
        const icLabelRes = validateSafeString(ic.label, `${prefix}.intermediateChecks[${i}].label`, {
          required: true,
          maxLen: 500,
        });
        if (!icLabelRes.ok) return icLabelRes;
        const icAnsRes = validateStringArray(ic.acceptedAnswers, `${prefix}.intermediateChecks[${i}].acceptedAnswers`, {
          minLen: 1,
          maxLen: 30,
          maxItemLen: 500,
          nonEmptyItems: true,
        });
        if (!icAnsRes.ok) return icAnsRes;
        if (typeof ic.points !== 'number' || !Number.isFinite(ic.points) || ic.points < 0 || ic.points > 50) {
          return { ok: false, error: `Body v ${prefix}.intermediateChecks[${i}].points musí být nezáporné číslo.` };
        }
        intermediateChecks.push({
          id: icIdRes.value,
          label: icLabelRes.value,
          acceptedAnswers: icAnsRes.value,
          points: ic.points,
        });
      }
    }

    if (raw.allowNotesWorkspace !== undefined && typeof raw.allowNotesWorkspace !== 'boolean') {
      return { ok: false, error: `Pole „${prefix}.allowNotesWorkspace“ musí být boolean.` };
    }

    let scoringRules;
    if (raw.scoringRules !== undefined) {
      if (!isPlainObject(raw.scoringRules)) {
        return { ok: false, error: `Pole „${prefix}.scoringRules“ musí být objekt.` };
      }
      if (
        raw.scoringRules.pointsPerResultField !== undefined &&
        (typeof raw.scoringRules.pointsPerResultField !== 'number' ||
          !Number.isFinite(raw.scoringRules.pointsPerResultField) ||
          raw.scoringRules.pointsPerResultField < 0 ||
          raw.scoringRules.pointsPerResultField > 50)
      ) {
        return { ok: false, error: `Pole „${prefix}.scoringRules.pointsPerResultField“ musí být nezáporné číslo.` };
      }
      if (
        raw.scoringRules.allRequiredForFullPoints !== undefined &&
        typeof raw.scoringRules.allRequiredForFullPoints !== 'boolean'
      ) {
        return { ok: false, error: `Pole „${prefix}.scoringRules.allRequiredForFullPoints“ musí být boolean.` };
      }
      scoringRules = stripUndefinedDeep({
        pointsPerResultField: raw.scoringRules.pointsPerResultField,
        allRequiredForFullPoints: raw.scoringRules.allRequiredForFullPoints,
      });
    }

    return {
      ok: true,
      value: stripUndefinedDeep({
        ...base,
        type: 'open_math_step_by_step',
        resultFields,
        intermediateChecks,
        allowNotesWorkspace: raw.allowNotesWorkspace,
        scoringRules,
      }),
    };
  }

  // geometry_construction
  const instructionsRes = validateSafeString(raw.instructions, `${prefix}.instructions`, {
    required: false,
    maxLen: 10000,
    trim: false,
  });
  if (!instructionsRes.ok) return instructionsRes;

  const printableSvgRes = validateSvgString(raw.printableDiagramSvg, `${prefix}.printableDiagramSvg`);
  if (!printableSvgRes.ok) return printableSvgRes;

  const solutionSvgRes = validateSvgString(raw.solutionDiagramSvg, `${prefix}.solutionDiagramSvg`);
  if (!solutionSvgRes.ok) return solutionSvgRes;

  let controlSubquestion;
  if (raw.controlSubquestion !== undefined) {
    const cs = raw.controlSubquestion;
    if (!isPlainObject(cs)) {
      return { ok: false, error: `Pole „${prefix}.controlSubquestion“ musí být objekt.` };
    }
    const csPromptRes = validateSafeString(cs.prompt, `${prefix}.controlSubquestion.prompt`, {
      required: true,
      maxLen: 5000,
    });
    if (!csPromptRes.ok) return csPromptRes;
    if (cs.inputType !== 'single_choice' && cs.inputType !== 'number') {
      return { ok: false, error: `Pole „${prefix}.controlSubquestion.inputType“ musí být 'single_choice' nebo 'number'.` };
    }
    if (typeof cs.points !== 'number' || !Number.isFinite(cs.points) || cs.points < 0 || cs.points > 50) {
      return { ok: false, error: `Pole „${prefix}.controlSubquestion.points“ musí být nezáporné číslo.` };
    }
    let csOptions;
    if (cs.options !== undefined) {
      if (!Array.isArray(cs.options) || cs.options.length > 10) {
        return { ok: false, error: `Pole „${prefix}.controlSubquestion.options“ musí být pole (max 10 možností).` };
      }
      csOptions = [];
      for (let i = 0; i < cs.options.length; i++) {
        const opt = cs.options[i];
        if (!isPlainObject(opt)) {
          return { ok: false, error: `Možnost ${prefix}.controlSubquestion.options[${i}] musí být objekt.` };
        }
        const kRes = validateSafeString(opt.key, `${prefix}.controlSubquestion.options[${i}].key`, {
          required: true,
          maxLen: 16,
        });
        if (!kRes.ok) return kRes;
        const tRes = validateSafeString(opt.text, `${prefix}.controlSubquestion.options[${i}].text`, {
          required: true,
          maxLen: 1000,
        });
        if (!tRes.ok) return tRes;
        csOptions.push({ key: kRes.value, text: tRes.value });
      }
    }
    const csCorrectKeyRes = validateSafeString(cs.correctKey, `${prefix}.controlSubquestion.correctKey`, {
      required: cs.inputType === 'single_choice',
      maxLen: 16,
    });
    if (!csCorrectKeyRes.ok) return csCorrectKeyRes;

    let csAccepted;
    if (cs.acceptedAnswers !== undefined || cs.inputType === 'number') {
      const accRes = validateStringArray(cs.acceptedAnswers, `${prefix}.controlSubquestion.acceptedAnswers`, {
        minLen: cs.inputType === 'number' ? 1 : 0,
        maxLen: 20,
        maxItemLen: 200,
        nonEmptyItems: true,
      });
      if (!accRes.ok) return accRes;
      csAccepted = accRes.value;
    }

    controlSubquestion = stripUndefinedDeep({
      prompt: csPromptRes.value,
      inputType: cs.inputType,
      options: csOptions,
      correctKey: csCorrectKeyRes.value || undefined,
      acceptedAnswers: csAccepted,
      points: cs.points,
    });
  }

  if (!Array.isArray(raw.selfAssessmentRubric) || raw.selfAssessmentRubric.length > 20) {
    return { ok: false, error: `Pole „${prefix}.selfAssessmentRubric“ musí být pole (max 20 kritérií).` };
  }
  const selfAssessmentRubric = [];
  for (let i = 0; i < raw.selfAssessmentRubric.length; i++) {
    const r = raw.selfAssessmentRubric[i];
    if (!isPlainObject(r)) {
      return { ok: false, error: `Kritérium ${prefix}.selfAssessmentRubric[${i}] musí být objekt.` };
    }
    const rIdRes = validateSafeString(r.id, `${prefix}.selfAssessmentRubric[${i}].id`, {
      required: true,
      maxLen: 64,
    });
    if (!rIdRes.ok) return rIdRes;
    const critRes = validateSafeString(r.criterion, `${prefix}.selfAssessmentRubric[${i}].criterion`, {
      required: true,
      maxLen: 1000,
    });
    if (!critRes.ok) return critRes;
    if (typeof r.points !== 'number' || !Number.isFinite(r.points) || r.points < 0 || r.points > 50) {
      return { ok: false, error: `Body v ${prefix}.selfAssessmentRubric[${i}].points musí být nezáporné číslo.` };
    }
    selfAssessmentRubric.push({
      id: rIdRes.value,
      criterion: critRes.value,
      points: r.points,
    });
  }

  return {
    ok: true,
    value: stripUndefinedDeep({
      ...base,
      type: 'geometry_construction',
      instructions: instructionsRes.value && instructionsRes.value.trim().length > 0 ? instructionsRes.value : undefined,
      printableDiagramSvg: printableSvgRes.value,
      solutionDiagramSvg: solutionSvgRes.value,
      controlSubquestion,
      selfAssessmentRubric,
    }),
  };
}

export function validateCermatTestPayload(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Tělo požadavku musí být JSON objekt s definicí testu.' };
  }

  const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!isValidCermatDocId(rawId)) {
    return {
      ok: false,
      error: 'Pole „id“ je povinné a smí obsahovat jen písmena, čísla, pomlčky a podtržítka (max 120 znaků).',
    };
  }

  const rawSlug = typeof raw.slug === 'string' ? raw.slug.trim() : rawId;
  if (!isValidCermatDocId(rawSlug)) {
    return {
      ok: false,
      error: 'Pole „slug“ smí obsahovat jen písmena, čísla, pomlčky a podtržítka (max 120 znaků).',
    };
  }

  const titleRes = validateSafeString(raw.title, 'title', { required: true, maxLen: 256 });
  if (!titleRes.ok) return titleRes;

  if (typeof raw.subject !== 'string' || !VALID_SUBJECTS.has(raw.subject)) {
    return { ok: false, error: 'Předmět („subject“) musí být „cj“ nebo „ma“.' };
  }

  if (typeof raw.year !== 'number' || !Number.isInteger(raw.year) || raw.year < 2000 || raw.year > 2100) {
    return { ok: false, error: 'Rok („year“) musí být celé číslo v rozmezí 2000–2100.' };
  }

  const termLabelRes = validateSafeString(raw.termLabel, 'termLabel', { required: true, maxLen: 128 });
  if (!termLabelRes.ok) return termLabelRes;

  if (
    typeof raw.officialQuestionCount !== 'number' ||
    !Number.isInteger(raw.officialQuestionCount) ||
    raw.officialQuestionCount < 1 ||
    raw.officialQuestionCount > 100
  ) {
    return { ok: false, error: 'Počet úloh („officialQuestionCount“) musí být celé číslo 1–100.' };
  }

  if (typeof raw.maxPoints !== 'number' || !Number.isFinite(raw.maxPoints) || raw.maxPoints < 1 || raw.maxPoints > 100) {
    return { ok: false, error: 'Maximální počet bodů („maxPoints“) musí být číslo 1–100.' };
  }

  if (
    typeof raw.timeLimitMinutes !== 'number' ||
    !Number.isFinite(raw.timeLimitMinutes) ||
    raw.timeLimitMinutes < 1 ||
    raw.timeLimitMinutes > 300
  ) {
    return { ok: false, error: 'Časový limit („timeLimitMinutes“) musí být číslo 1–300 minut.' };
  }

  const descRes = validateSafeString(raw.description ?? '', 'description', { required: false, maxLen: 5000 });
  if (!descRes.ok) return descRes;

  if (typeof raw.isPublic !== 'boolean') {
    return { ok: false, error: 'Pole „isPublic“ musí být boolean (true/false).' };
  }

  if (raw.isHidden !== undefined && typeof raw.isHidden !== 'boolean') {
    return { ok: false, error: 'Pole „isHidden“ musí být boolean (true/false).' };
  }

  if (raw.isLinkOnly !== undefined && typeof raw.isLinkOnly !== 'boolean') {
    return { ok: false, error: 'Pole „isLinkOnly“ musí být boolean (true/false).' };
  }

  if (raw.hideResultsForStudents !== undefined && typeof raw.hideResultsForStudents !== 'boolean') {
    return { ok: false, error: 'Pole „hideResultsForStudents“ musí být boolean (true/false).' };
  }

  let normalizedShareToken;
  if (raw.shareToken !== undefined && raw.shareToken !== null && raw.shareToken !== '') {
    if (typeof raw.shareToken !== 'string' || !isValidCermatShareToken(raw.shareToken)) {
      return {
        ok: false,
        error: 'Pole „shareToken“ musí obsahovat 16–128 bezpečných znaků (písmena, čísla, pomlčky, podtržítka).',
      };
    }
    normalizedShareToken = raw.shareToken.trim();
  }

  const isHidden = Boolean(raw.isHidden);
  const isLinkOnly = Boolean(raw.isLinkOnly) && !isHidden;
  const isPublic = isLinkOnly ? false : raw.isPublic;

  if (!Array.isArray(raw.parentContexts) || raw.parentContexts.length > 50) {
    return { ok: false, error: 'Pole „parentContexts“ musí být pole (max 50 kontextů).' };
  }
  const seenContextIds = new Set();
  const parentContexts = [];
  for (let i = 0; i < raw.parentContexts.length; i++) {
    const ctxRes = validateCermatParentContext(raw.parentContexts[i], i);
    if (!ctxRes.ok) return ctxRes;
    if (seenContextIds.has(ctxRes.value.id)) {
      return { ok: false, error: `Duplicitní ID výchozího kontextu „${ctxRes.value.id}“.` };
    }
    seenContextIds.add(ctxRes.value.id);
    parentContexts.push(ctxRes.value);
  }

  if (!Array.isArray(raw.questions) || raw.questions.length > 100) {
    return { ok: false, error: 'Pole „questions“ musí být pole (max 100 úloh).' };
  }
  const seenQuestionIds = new Set();
  const questions = [];
  for (let i = 0; i < raw.questions.length; i++) {
    const qRes = validateCermatQuestion(raw.questions[i], i);
    if (!qRes.ok) return qRes;
    if (seenQuestionIds.has(qRes.value.id)) {
      return { ok: false, error: `Duplicitní ID úlohy „${qRes.value.id}“.` };
    }
    seenQuestionIds.add(qRes.value.id);
    questions.push(qRes.value);
  }

  const normalized = stripUndefinedDeep({
    id: rawId,
    slug: rawSlug,
    title: titleRes.value,
    subject: raw.subject,
    year: raw.year,
    termLabel: termLabelRes.value,
    officialQuestionCount: raw.officialQuestionCount,
    maxPoints: raw.maxPoints,
    timeLimitMinutes: raw.timeLimitMinutes,
    description: descRes.value ?? '',
    isPublic,
    isHidden,
    isLinkOnly,
    shareToken: isLinkOnly ? normalizedShareToken : undefined,
    ...(raw.hideResultsForStudents !== undefined
      ? { hideResultsForStudents: Boolean(raw.hideResultsForStudents) }
      : {}),
    parentContexts,
    questions,
  });

  const serializedBytes = Buffer.byteLength(JSON.stringify(normalized), 'utf8');
  if (serializedBytes > MAX_TEST_SERIALIZED_BYTES) {
    return {
      ok: false,
      error: `Test přesahuje maximální povolenou velikost (${Math.round(MAX_TEST_SERIALIZED_BYTES / 1024)} KB).`,
    };
  }

  return { ok: true, value: normalized };
}

export function validateCermatFormulaSections(raw) {
  if (!Array.isArray(raw) || raw.length > 50) {
    return { ok: false, error: 'Seznam sekcí vzorců („sections“) musí být pole (max 50 sekcí).' };
  }

  const seenIds = new Set();
  const sections = [];
  for (let i = 0; i < raw.length; i++) {
    const sec = raw[i];
    if (!isPlainObject(sec)) {
      return { ok: false, error: `Sekce vzorců [${i}] musí být objekt.` };
    }
    const idRes = validateSafeString(sec.id, `sections[${i}].id`, { required: true, maxLen: 120 });
    if (!idRes.ok) return idRes;
    if (seenIds.has(idRes.value)) {
      return { ok: false, error: `Duplicitní ID sekce vzorců „${idRes.value}“.` };
    }
    seenIds.add(idRes.value);

    const titleRes = validateSafeString(sec.title, `sections[${i}].title`, { required: true, maxLen: 256 });
    if (!titleRes.ok) return titleRes;

    const subtitleRes = validateSafeString(sec.subtitle, `sections[${i}].subtitle`, {
      required: false,
      maxLen: 500,
    });
    if (!subtitleRes.ok) return subtitleRes;

    if (!Array.isArray(sec.items) || sec.items.length > 50) {
      return { ok: false, error: `Sekce „${titleRes.value}“ musí mít pole položek (max 50).` };
    }
    const items = [];
    for (let j = 0; j < sec.items.length; j++) {
      const item = sec.items[j];
      if (!isPlainObject(item)) {
        return { ok: false, error: `Položka vzorce sections[${i}].items[${j}] musí být objekt.` };
      }
      const labelRes = validateSafeString(item.label, `sections[${i}].items[${j}].label`, {
        required: true,
        maxLen: 256,
      });
      if (!labelRes.ok) return labelRes;
      const formulaRes = validateSafeString(item.formula, `sections[${i}].items[${j}].formula`, {
        required: true,
        maxLen: 2000,
      });
      if (!formulaRes.ok) return formulaRes;
      const noteRes = validateSafeString(item.note, `sections[${i}].items[${j}].note`, {
        required: false,
        maxLen: 1000,
      });
      if (!noteRes.ok) return noteRes;

      items.push(
        stripUndefinedDeep({
          label: labelRes.value,
          formula: formulaRes.value,
          note: noteRes.value || undefined,
        })
      );
    }

    sections.push(
      stripUndefinedDeep({
        id: idRes.value,
        title: titleRes.value,
        subtitle: subtitleRes.value || undefined,
        items,
      })
    );
  }

  const serializedBytes = Buffer.byteLength(JSON.stringify(sections), 'utf8');
  if (serializedBytes > MAX_FORMULAS_SERIALIZED_BYTES) {
    return {
      ok: false,
      error: `Přehled vzorců přesahuje maximální velikost (${Math.round(MAX_FORMULAS_SERIALIZED_BYTES / 1024)} KB).`,
    };
  }

  return { ok: true, value: sections };
}

export function sortCermatTests(tests) {
  return [...tests].sort((a, b) => {
    const yearDiff = Number(b?.year || 0) - Number(a?.year || 0);
    if (yearDiff !== 0) return yearDiff;
    const subjCmp = String(a?.subject || '').localeCompare(String(b?.subject || ''), 'cs');
    if (subjCmp !== 0) return subjCmp;
    return String(a?.title || '').localeCompare(String(b?.title || ''), 'cs');
  });
}

export function filterPublicCermatTests(tests) {
  return sortCermatTests(
    (Array.isArray(tests) ? tests : []).filter(
      (t) => t && t.isPublic === true && t.isHidden !== true && t.isLinkOnly !== true
    )
  );
}

function stripTestSecretFields(test) {
  if (!test || typeof test !== 'object') return test;
  const { shareToken: _ignoredToken, createdBy: _ignoredCreator, ...safe } = test;
  return safe;
}

function extractTestAccessMeta(test) {
  return {
    id: test.id,
    title: test.title,
    subject: test.subject,
    year: test.year,
    termLabel: test.termLabel,
  };
}

export function sanitizeCatalogTestForViewer(test, hasPaidAccess, isTeacher = false) {
  const safe = stripTestSecretFields(test);
  const questionCount = Array.isArray(test?.questions)
    ? test.questions.length
    : Number(test?.officialQuestionCount || 0);

  if (!hasPaidAccess) {
    return {
      ...safe,
      questions: [],
      parentContexts: [],
      questionCount,
      locked: true,
    };
  }

  const viewerSafe =
    !isTeacher && safe?.hideResultsForStudents === true
      ? stripAnswersForHiddenResultsTest(safe)
      : safe;

  return {
    ...viewerSafe,
    questionCount,
    locked: false,
  };
}

function defaultSerialize(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (typeof obj.toDate === 'function') return obj.toDate().toISOString();
  if (Array.isArray(obj)) return obj.map(defaultSerialize);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object' && typeof v.toDate === 'function') {
      out[k] = v.toDate().toISOString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function registerCermatRoutes(app, deps) {
  const {
    db,
    requireAuth,
    requireTeacher,
    optionalAuth,
    isUserPaidOrTeacher = (user) =>
      Boolean(
        user &&
          (user.role === 'teacher' ||
            user.role === 'premium' ||
            user.role === 'course' ||
            (Array.isArray(user.enrolledCourseIds) && user.enrolledCourseIds.length > 0))
      ),
    setPublicCatalogCacheHeaders,
    serializeTimestampFields = defaultSerialize,
  } = deps;

  const applyPublicCache = (req, res) => {
    if (typeof setPublicCatalogCacheHeaders === 'function') {
      setPublicCatalogCacheHeaders(req, res);
    }
  };

  // ===========================================================================
  // PUBLIC READ ENDPOINTS (optional Bearer token for Premium / link-only / teacher)
  // ===========================================================================

  app.get('/api/cermat-tests', optionalAuth, async (req, res) => {
    try {
      const [testsSnap, catalogSnap] = await Promise.all([
        db.collection(COLLECTION_TESTS).get(),
        db.collection(COLLECTION_CONFIG).doc(DOC_CONFIG_CATALOG).get(),
      ]);

      const seeded = Boolean(catalogSnap.exists && catalogSnap.data()?.seeded === true);
      const rawTests = testsSnap.docs.map((d) => ({
        id: d.id,
        ...serializeTimestampFields(d.data() || {}),
      }));
      const isTeacher = req.user?.role === 'teacher';
      const hasPaidAccess = Boolean(isUserPaidOrTeacher(req.user));
      const tests = filterPublicCermatTests(rawTests).map((t) =>
        sanitizeCatalogTestForViewer(t, hasPaidAccess, isTeacher)
      );

      if (req.user) {
        res.setHeader('Cache-Control', 'private, no-store');
      } else {
        applyPublicCache(req, res);
      }
      return res.json({ tests, seeded, source: 'firestore', locked: !hasPaidAccess });
    } catch (err) {
      console.error('[CERMAT Public Tests List Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst seznam přijímačkových testů.' });
    }
  });

  // Helper: find test document by ID or slug
  async function findCermatTestDoc(rawTestId) {
    const directSnap = await db.collection(COLLECTION_TESTS).doc(rawTestId).get();
    if (directSnap.exists) return directSnap;
    const slugQuery = await db
      .collection(COLLECTION_TESTS)
      .where('slug', '==', rawTestId)
      .limit(1)
      .get();
    if (!slugQuery.empty) return slugQuery.docs[0];
    return null;
  }

  function toEpochMsSafe(iso) {
    if (!iso || typeof iso !== 'string') return 0;
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  // Student's own best scores across CERMAT tests (respects live hideResultsForStudents)
  app.get('/api/cermat-tests/my-best-scores', requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const isTeacher = req.user?.role === 'teacher';
      const [attemptsSnap, testsSnap] = await Promise.all([
        db.collection(COLLECTION_ATTEMPTS).where('uid', '==', uid).get(),
        db.collection(COLLECTION_TESTS).get(),
      ]);

      const hiddenByTestId = new Map();
      for (const docSnap of testsSnap.docs) {
        const data = docSnap.data() || {};
        hiddenByTestId.set(docSnap.id, data.hideResultsForStudents === true);
      }

      const bestByTest = {};
      for (const d of attemptsSnap.docs) {
        const raw = serializeTimestampFields(d.data() || {});
        if (raw.status !== 'submitted' || typeof raw.testId !== 'string') continue;

        const isHiddenForViewer = !isTeacher && hiddenByTestId.get(raw.testId) === true;
        const submittedTs = raw.submittedAt || raw.updatedAt || raw.startedAt || '';
        const score = isHiddenForViewer ? 0 : Number(raw.score) || 0;
        const maxScore = Number(raw.maxScore) || 50;
        const percentage = isHiddenForViewer ? 0 : Number(raw.percentage) || 0;

        const existing = bestByTest[raw.testId];
        if (!existing) {
          bestByTest[raw.testId] = {
            bestScore: score,
            maxScore,
            bestPercentage: percentage,
            attemptsCount: 1,
            lastAttemptId: d.id,
            lastSubmittedAt: submittedTs,
            resultsHidden: isHiddenForViewer,
          };
        } else {
          existing.attemptsCount += 1;
          if (!isHiddenForViewer) {
            if (
              score > existing.bestScore ||
              (score === existing.bestScore && percentage > existing.bestPercentage)
            ) {
              existing.bestScore = score;
              existing.maxScore = maxScore;
              existing.bestPercentage = percentage;
            }
          }
          if (toEpochMsSafe(submittedTs) > toEpochMsSafe(existing.lastSubmittedAt)) {
            existing.lastAttemptId = d.id;
            existing.lastSubmittedAt = submittedTs;
          }
        }
      }

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ bestByTest });
    } catch (err) {
      console.error('[CERMAT My Best Scores Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst přehled odevzdaných testů.' });
    }
  });

  // Server-side authoritative submission & evaluation (mandatory for hidden-results tests, also supports standard tests)
  app.post('/api/cermat-tests/:testId/submit', requireAuth, async (req, res) => {
    const rawTestId = String(req.params.testId || '').trim();
    if (!isValidCermatDocId(rawTestId)) {
      return res.status(400).json({ error: 'Neplatné ID testu.' });
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const providedToken = String(
      body.shareToken || req.query?.token || req.headers['x-cermat-share-token'] || ''
    ).trim();

    try {
      const foundSnap = await findCermatTestDoc(rawTestId);
      if (!foundSnap) {
        return res.status(404).json({ error: 'Test nebyl nalezen.' });
      }

      const fullTest = {
        id: foundSnap.id,
        ...serializeTimestampFields(foundSnap.data() || {}),
      };

      const isTeacher = req.user?.role === 'teacher';
      const hasPaidAccess = Boolean(isUserPaidOrTeacher(req.user));

      if (!isTeacher) {
        const isLinkOnlyTest =
          fullTest.isLinkOnly === true &&
          fullTest.isHidden !== true &&
          isValidCermatShareToken(fullTest.shareToken);
        const isPublicCatalogTest =
          fullTest.isPublic === true && fullTest.isHidden !== true && fullTest.isLinkOnly !== true;

        if (isLinkOnlyTest) {
          if (!providedToken || !timingSafeTokenEqual(providedToken, fullTest.shareToken)) {
            return res.status(404).json({ error: 'Test nebyl nalezen.' });
          }
        } else if (isPublicCatalogTest) {
          if (!hasPaidAccess) {
            return res.status(403).json({
              error: 'Přijímačkové testy jsou dostupné pro předplatitele ProEducator Premium.',
              code: 'PREMIUM_REQUIRED',
            });
          }
        } else {
          return res.status(404).json({ error: 'Test nebyl nalezen.' });
        }
      }

      const rawAttemptId = typeof body.attemptId === 'string' ? body.attemptId.trim() : '';
      const safeAttemptId =
        rawAttemptId && /^[A-Za-z0-9_-]{4,160}$/.test(rawAttemptId)
          ? rawAttemptId
          : `cermat_${fullTest.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}_${Date.now()}_${crypto
              .randomBytes(3)
              .toString('hex')}`;

      const mode = body.mode === 'exam' ? 'exam' : 'training';
      const answers = isPlainObject(body.answers) ? body.answers : {};
      const flaggedQuestionIds = Array.isArray(body.flaggedQuestionIds)
        ? body.flaggedQuestionIds.filter((x) => typeof x === 'string').slice(0, 60)
        : [];
      const selfAssessments = isPlainObject(body.selfAssessments) ? body.selfAssessments : {};
      const checkedQuestionIds =
        !isTeacher && fullTest.hideResultsForStudents === true
          ? []
          : Array.isArray(body.checkedQuestionIds)
            ? body.checkedQuestionIds.filter((x) => typeof x === 'string').slice(0, 60)
            : [];

      const remainingSeconds = Math.max(
        0,
        Math.min(14400, Number.isFinite(Number(body.remainingSeconds)) ? Number(body.remainingSeconds) : 0)
      );
      const elapsedSeconds = Math.max(
        0,
        Math.min(14400, Number.isFinite(Number(body.elapsedSeconds)) ? Number(body.elapsedSeconds) : 0)
      );

      const attemptRef = db.collection(COLLECTION_ATTEMPTS).doc(safeAttemptId);
      const existingSnap = await attemptRef.get();
      const hideForStudent = !isTeacher && fullTest.hideResultsForStudents === true;

      if (existingSnap.exists) {
        const existingData = serializeTimestampFields(existingSnap.data() || {});
        if (existingData.uid !== req.user.uid) {
          return res.status(403).json({ error: 'Nemáte oprávnění upravovat cizí pokus.' });
        }
        if (existingData.status === 'submitted') {
          res.setHeader('Cache-Control', 'private, no-store');
          return res.json({
            attempt: hideForStudent ? stripHiddenAttemptForStudent(existingData) : existingData,
            resultsHidden: hideForStudent,
          });
        }
      }

      const evaluation = evaluateCermatTest(fullTest, answers, selfAssessments);
      const nowIso = new Date().toISOString();
      const startedAt =
        typeof body.startedAt === 'string' && body.startedAt.trim().length > 0 && body.startedAt.length <= 40
          ? body.startedAt.trim()
          : nowIso;
      const createdAt =
        existingSnap.exists && existingSnap.data()?.createdAt
          ? serializeTimestampFields({ v: existingSnap.data().createdAt }).v
          : startedAt;

      const submittedDoc = stripUndefinedDeep({
        id: safeAttemptId,
        uid: req.user.uid,
        testId: fullTest.id,
        subject: fullTest.subject,
        mode,
        status: 'submitted',
        answers,
        flaggedQuestionIds,
        selfAssessments,
        checkedQuestionIds,
        remainingSeconds,
        elapsedSeconds,
        score: Math.max(0, Math.min(100, evaluation.totalEarnedPoints)),
        maxScore: Math.max(1, Math.min(100, evaluation.maxPoints || fullTest.maxPoints || 50)),
        percentage: Math.max(0, Math.min(100, evaluation.percentage)),
        questionResults: evaluation.questionResults,
        resultsHidden: fullTest.hideResultsForStudents === true,
        startedAt,
        createdAt,
        submittedAt: nowIso,
        updatedAt: nowIso,
      });

      await attemptRef.set(submittedDoc);

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({
        attempt: hideForStudent ? stripHiddenAttemptForStudent(submittedDoc) : submittedDoc,
        resultsHidden: hideForStudent,
      });
    } catch (err) {
      console.error('[CERMAT Submit Attempt Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se odevzdat a uložit test.' });
    }
  });

  // Student reads their own submitted attempt (dynamically respects live test.hideResultsForStudents)
  app.get('/api/cermat-tests/:testId/my-attempt', requireAuth, async (req, res) => {
    const rawTestId = String(req.params.testId || '').trim();
    if (!isValidCermatDocId(rawTestId)) {
      return res.status(400).json({ error: 'Neplatné ID testu.' });
    }
    const attemptIdParam =
      typeof req.query?.attemptId === 'string' ? req.query.attemptId.trim() : '';

    try {
      const foundSnap = await findCermatTestDoc(rawTestId);
      if (!foundSnap) {
        return res.status(404).json({ error: 'Test nebyl nalezen.' });
      }
      const fullTest = {
        id: foundSnap.id,
        ...serializeTimestampFields(foundSnap.data() || {}),
      };
      const isTeacher = req.user?.role === 'teacher';
      const hideForStudent = !isTeacher && fullTest.hideResultsForStudents === true;

      let matchedAttempt = null;
      if (attemptIdParam && /^[A-Za-z0-9_-]{4,160}$/.test(attemptIdParam)) {
        const snap = await db.collection(COLLECTION_ATTEMPTS).doc(attemptIdParam).get();
        if (snap.exists) {
          const data = { id: snap.id, ...serializeTimestampFields(snap.data() || {}) };
          if (data.uid === req.user.uid && data.testId === fullTest.id && data.status === 'submitted') {
            matchedAttempt = data;
          }
        }
      } else {
        const snap = await db.collection(COLLECTION_ATTEMPTS).where('uid', '==', req.user.uid).get();
        for (const d of snap.docs) {
          const data = { id: d.id, ...serializeTimestampFields(d.data() || {}) };
          if (data.testId !== fullTest.id || data.status !== 'submitted') continue;
          if (
            !matchedAttempt ||
            toEpochMsSafe(data.submittedAt || data.updatedAt || data.startedAt) >
              toEpochMsSafe(
                matchedAttempt.submittedAt || matchedAttempt.updatedAt || matchedAttempt.startedAt
              )
          ) {
            matchedAttempt = data;
          }
        }
      }

      res.setHeader('Cache-Control', 'private, no-store');
      if (!matchedAttempt) {
        return res.json({ attempt: null, resultsHidden: hideForStudent });
      }

      return res.json({
        attempt: hideForStudent ? stripHiddenAttemptForStudent(matchedAttempt) : matchedAttempt,
        resultsHidden: hideForStudent,
      });
    } catch (err) {
      console.error('[CERMAT My Attempt Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst výsledek testu.' });
    }
  });

  app.get('/api/cermat-tests/:testId', optionalAuth, async (req, res) => {
    const rawTestId = String(req.params.testId || '').trim();
    if (!isValidCermatDocId(rawTestId)) {
      return res.status(400).json({ error: 'Neplatné ID testu.' });
    }

    const providedToken = String(
      req.query?.token || req.headers['x-cermat-share-token'] || ''
    ).trim();

    try {
      const [directSnap, catalogSnap] = await Promise.all([
        db.collection(COLLECTION_TESTS).doc(rawTestId).get(),
        db.collection(COLLECTION_CONFIG).doc(DOC_CONFIG_CATALOG).get(),
      ]);
      const seeded = Boolean(catalogSnap.exists && catalogSnap.data()?.seeded === true);

      let foundSnap = directSnap.exists ? directSnap : null;
      if (!foundSnap) {
        const slugQuery = await db
          .collection(COLLECTION_TESTS)
          .where('slug', '==', rawTestId)
          .limit(1)
          .get();
        if (!slugQuery.empty) {
          foundSnap = slugQuery.docs[0];
        }
      }

      const isTeacher = req.user?.role === 'teacher';
      const hasPaidAccess = Boolean(isUserPaidOrTeacher(req.user));

      if (!foundSnap) {
        if (!seeded && hasPaidAccess) {
          res.setHeader('Cache-Control', 'private, no-store');
          return res.json({ test: null, seeded: false });
        }
        if (!seeded && !hasPaidAccess && !providedToken) {
          res.setHeader('Cache-Control', 'private, no-store');
          return res.status(403).json({
            error: 'Přijímačkové testy jsou dostupné pro předplatitele ProEducator Premium.',
            code: 'PREMIUM_REQUIRED',
            locked: true,
            seeded: false,
          });
        }
        return res.status(404).json({ error: 'Test nebyl nalezen.', seeded });
      }

      const test = {
        id: foundSnap.id,
        ...serializeTimestampFields(foundSnap.data() || {}),
      };

      res.setHeader('Cache-Control', 'private, no-store');

      // Učitel má vždy náhled testu bez omezení (včetně konceptů a link-only bez tokenu)
      if (isTeacher) {
        return res.json({ test: stripTestSecretFields(test) });
      }

      // Test přístupný výhradně přes tajný odkaz (vyžaduje přihlášení, nevyžaduje Premium)
      const isLinkOnlyTest =
        test.isLinkOnly === true &&
        test.isHidden !== true &&
        isValidCermatShareToken(test.shareToken);

      if (isLinkOnlyTest) {
        if (!providedToken || !timingSafeTokenEqual(providedToken, test.shareToken)) {
          return res.status(404).json({ error: 'Test nebyl nalezen.', seeded });
        }
        if (!req.user?.uid) {
          return res.status(401).json({
            error: 'Pro otevření tohoto sdíleného testu se prosím přihlas nebo zdarma zaregistruj.',
            code: 'AUTH_REQUIRED',
            requiresAuth: true,
            testMeta: extractTestAccessMeta(test),
          });
        }
        const safeLinkTest = stripTestSecretFields(test);
        return res.json({
          test:
            safeLinkTest.hideResultsForStudents === true
              ? stripAnswersForHiddenResultsTest(safeLinkTest)
              : safeLinkTest,
        });
      }

      // Standardní veřejný test v katalogu (pouze Premium / kurz / učitel)
      const isPublicCatalogTest =
        test.isPublic === true && test.isHidden !== true && test.isLinkOnly !== true;

      if (!isPublicCatalogTest) {
        return res.status(404).json({ error: 'Test nebyl nalezen.', seeded });
      }

      if (!hasPaidAccess) {
        return res.status(403).json({
          error: 'Přijímačkové testy jsou dostupné pro předplatitele ProEducator Premium.',
          code: 'PREMIUM_REQUIRED',
          locked: true,
          testMeta: extractTestAccessMeta(test),
        });
      }

      const safePublicTest = stripTestSecretFields(test);
      return res.json({
        test:
          safePublicTest.hideResultsForStudents === true
            ? stripAnswersForHiddenResultsTest(safePublicTest)
            : safePublicTest,
      });
    } catch (err) {
      console.error('[CERMAT Public Test Detail Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst detail testu.' });
    }
  });

  app.get('/api/cermat-formulas', async (req, res) => {
    try {
      const docSnap = await db.collection(COLLECTION_FORMULAS).doc(DOC_FORMULAS_MATH).get();
      applyPublicCache(req, res);
      if (!docSnap.exists) {
        return res.json({ sections: null, updatedAt: null });
      }
      const data = serializeTimestampFields(docSnap.data() || {});
      return res.json({
        sections: Array.isArray(data.sections) ? data.sections : null,
        updatedAt: data.updatedAt || null,
      });
    } catch (err) {
      console.error('[CERMAT Public Formulas Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst přehled vzorců.' });
    }
  });

  // Serve uploaded CERMAT test images stored in Firestore (unguessable ID, strict raster MIME + nosniff)
  app.get('/api/cermat-images/:imageId', async (req, res) => {
    const imageId = String(req.params.imageId || '').trim();
    if (!SAFE_CERMAT_IMAGE_ID_RE.test(imageId)) {
      return res.status(400).json({ error: 'Neplatné ID obrázku.' });
    }

    try {
      const snap = await db.collection(COLLECTION_IMAGES).doc(imageId).get();
      if (!snap.exists) {
        return res.status(404).json({ error: 'Obrázek nebyl nalezen.' });
      }
      const data = snap.data() || {};
      const contentType = String(data.contentType || '').toLowerCase();
      const base64 = typeof data.base64 === 'string' ? data.base64 : '';
      if (!ALLOWED_RASTER_IMAGE_MIMES.has(contentType) || !base64) {
        return res.status(404).json({ error: 'Obrázek nebyl nalezen.' });
      }

      const buf = Buffer.from(base64, 'base64');
      if (!buf.length) {
        return res.status(404).json({ error: 'Obrázek je prázdný.' });
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(buf);
    } catch (err) {
      console.error('[CERMAT Image Fetch Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst obrázek.' });
    }
  });

  // ===========================================================================
  // TEACHER-ONLY ADMIN ENDPOINTS (strict Firebase ID token + teacher role)
  // ===========================================================================

  // Upload a raster image for a CERMAT test question or parent context (stored in Firestore cermatTestImages)
  app.post('/api/admin/cermat-images', requireAuth, requireTeacher, async (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const rawDataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    let contentType = typeof body.contentType === 'string' ? body.contentType.trim().toLowerCase() : '';
    let rawBase64 = typeof body.base64 === 'string' ? body.base64.trim() : '';

    if (rawDataUrl) {
      const match = rawDataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return res.status(400).json({
          error: 'Podporované jsou pouze obrázky JPG, PNG, WebP nebo GIF.',
        });
      }
      contentType = match[1].toLowerCase();
      rawBase64 = match[2].replace(/\s+/g, '');
    } else {
      rawBase64 = rawBase64.replace(/\s+/g, '');
    }

    if (!ALLOWED_RASTER_IMAGE_MIMES.has(contentType)) {
      return res.status(400).json({
        error: 'Podporované jsou pouze obrázky JPG, PNG, WebP nebo GIF.',
      });
    }
    if (!rawBase64 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
      return res.status(400).json({ error: 'Neplatná data obrázku.' });
    }

    const buf = Buffer.from(rawBase64, 'base64');
    if (buf.length === 0) {
      return res.status(400).json({ error: 'Soubor obrázku je prázdný.' });
    }
    if (buf.length > MAX_CERMAT_IMAGE_BINARY_BYTES) {
      return res.status(413).json({
        error: 'Obrázek je příliš velký i po kompresi (max 700 KB). Zkuste menší rozlišení.',
      });
    }

    const detectedMime = detectRasterImageMagicBytes(buf);
    if (!detectedMime || !ALLOWED_RASTER_IMAGE_MIMES.has(detectedMime)) {
      return res.status(400).json({
        error: 'Soubor neodpovídá platnému formátu obrázku (JPG, PNG, WebP, GIF).',
      });
    }

    const scope = body.scope === 'context' ? 'ctx' : 'q';
    const safeItem =
      String(body.itemId || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24) || 'img';
    const imageId = `cimg_${scope}_${safeItem}_${Date.now()}_${crypto.randomBytes(10).toString('hex')}`;
    const nowIso = new Date().toISOString();

    try {
      await db.collection(COLLECTION_IMAGES).doc(imageId).set({
        id: imageId,
        ownerId: req.user.uid,
        scope,
        itemId: safeItem,
        contentType: detectedMime,
        byteSize: buf.length,
        base64: buf.toString('base64'),
        createdAt: nowIso,
      });

      return res.status(201).json({
        imageId,
        url: `/api/cermat-images/${imageId}`,
        contentType: detectedMime,
        byteSize: buf.length,
      });
    } catch (err) {
      console.error('[CERMAT Admin Image Upload Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se uložit obrázek na server.' });
    }
  });

  app.get('/api/admin/cermat-tests', requireAuth, requireTeacher, async (_req, res) => {
    try {
      const [testsSnap, catalogSnap] = await Promise.all([
        db.collection(COLLECTION_TESTS).get(),
        db.collection(COLLECTION_CONFIG).doc(DOC_CONFIG_CATALOG).get(),
      ]);
      const seeded = Boolean(catalogSnap.exists && catalogSnap.data()?.seeded === true);
      const tests = sortCermatTests(
        testsSnap.docs.map((d) => ({
          id: d.id,
          ...serializeTimestampFields(d.data() || {}),
        }))
      );
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ tests, seeded });
    } catch (err) {
      console.error('[CERMAT Admin List Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst administraci testů.' });
    }
  });

  app.post('/api/admin/cermat-tests/seed', requireAuth, requireTeacher, async (req, res) => {
    const body = req.body || {};
    const { tests: rawTests, formulas: rawFormulas, overwrite = false } = body;

    if (!Array.isArray(rawTests)) {
      return res.status(400).json({ error: 'Pole „tests“ musí být pole testů k importu.' });
    }
    if (rawTests.length > MAX_SEED_TESTS_BATCH) {
      return res.status(400).json({ error: `Najednou lze importovat maximálně ${MAX_SEED_TESTS_BATCH} testů.` });
    }

    const validatedTests = [];
    const seenIds = new Set();
    const seenSlugs = new Set();
    for (let i = 0; i < rawTests.length; i++) {
      const check = validateCermatTestPayload(rawTests[i]);
      if (!check.ok) {
        return res.status(400).json({ error: `Chyba v testu #${i + 1}: ${check.error}` });
      }
      if (seenIds.has(check.value.id) || seenSlugs.has(check.value.slug)) {
        return res.status(400).json({ error: `Duplicitní ID nebo slug v dávce: „${check.value.id}“.` });
      }
      seenIds.add(check.value.id);
      seenSlugs.add(check.value.slug);
      validatedTests.push(check.value);
    }

    let validatedFormulas = null;
    if (rawFormulas !== undefined) {
      const fCheck = validateCermatFormulaSections(rawFormulas);
      if (!fCheck.ok) {
        return res.status(400).json({ error: fCheck.error });
      }
      validatedFormulas = fCheck.value;
    }

    const shouldOverwrite = overwrite === true;
    const nowIso = new Date().toISOString();
    let importedTests = 0;
    let skippedTests = 0;
    let seededFormulas = false;

    try {
      for (const test of validatedTests) {
        const ref = db.collection(COLLECTION_TESTS).doc(test.id);
        const existing = await ref.get();
        if (existing.exists && !shouldOverwrite) {
          skippedTests += 1;
          continue;
        }
        const existingData = existing.exists ? serializeTimestampFields(existing.data() || {}) : null;
        const docToSave = stripUndefinedDeep({
          ...test,
          createdBy: existingData?.createdBy || req.user.uid,
          createdAt: existingData?.createdAt || nowIso,
          updatedAt: nowIso,
        });
        await ref.set(docToSave);
        importedTests += 1;
      }

      if (validatedFormulas !== null) {
        const formulasRef = db.collection(COLLECTION_FORMULAS).doc(DOC_FORMULAS_MATH);
        const existingFormulas = await formulasRef.get();
        if (!existingFormulas.exists || shouldOverwrite) {
          await formulasRef.set({
            sections: validatedFormulas,
            updatedAt: nowIso,
            updatedBy: req.user.uid,
          });
          seededFormulas = true;
        }
      }

      await db
        .collection(COLLECTION_CONFIG)
        .doc(DOC_CONFIG_CATALOG)
        .set(
          {
            seeded: true,
            seededAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true }
        );

      return res.json({ importedTests, skippedTests, seededFormulas });
    } catch (err) {
      console.error('[CERMAT Admin Seed Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se naimportovat výchozí testy.' });
    }
  });

  app.post('/api/admin/cermat-tests', requireAuth, requireTeacher, async (req, res) => {
    const check = validateCermatTestPayload(req.body);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const validated = check.value;
    const nowIso = new Date().toISOString();

    try {
      const docRef = db.collection(COLLECTION_TESTS).doc(validated.id);
      const [existingById, existingBySlug] = await Promise.all([
        docRef.get(),
        db.collection(COLLECTION_TESTS).where('slug', '==', validated.slug).limit(1).get(),
      ]);

      if (existingById.exists) {
        return res.status(409).json({ error: `Test s ID „${validated.id}“ již existuje.` });
      }
      if (!existingBySlug.empty) {
        return res.status(409).json({ error: `Test se slugem „${validated.slug}“ již existuje.` });
      }

      const shareToken = validated.isLinkOnly
        ? isValidCermatShareToken(validated.shareToken)
          ? validated.shareToken
          : generateCermatShareToken()
        : undefined;

      const testToSave = stripUndefinedDeep({
        ...validated,
        shareToken,
        createdBy: req.user.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      await Promise.all([
        docRef.set(testToSave),
        db
          .collection(COLLECTION_CONFIG)
          .doc(DOC_CONFIG_CATALOG)
          .set({ seeded: true, updatedAt: nowIso }, { merge: true }),
      ]);

      return res.status(201).json({ test: testToSave });
    } catch (err) {
      console.error('[CERMAT Admin Create Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se vytvořit nový test.' });
    }
  });

  app.put('/api/admin/cermat-tests/:testId', requireAuth, requireTeacher, async (req, res) => {
    const rawTestId = String(req.params.testId || '').trim();
    if (!isValidCermatDocId(rawTestId)) {
      return res.status(400).json({ error: 'Neplatné ID testu.' });
    }

    const body = isPlainObject(req.body) ? req.body : {};
    if (body.id !== undefined && String(body.id).trim() !== rawTestId) {
      return res.status(400).json({ error: 'ID testu v těle požadavku se musí shodovat s ID v URL.' });
    }

    const check = validateCermatTestPayload({ ...body, id: rawTestId });
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const validated = check.value;
    const nowIso = new Date().toISOString();

    try {
      const docRef = db.collection(COLLECTION_TESTS).doc(rawTestId);
      const [existingSnap, slugSnap] = await Promise.all([
        docRef.get(),
        db.collection(COLLECTION_TESTS).where('slug', '==', validated.slug).get(),
      ]);

      const slugConflict = slugSnap.docs.find((d) => d.id !== rawTestId);
      if (slugConflict) {
        return res.status(409).json({ error: `Jiný test již používá slug „${validated.slug}“.` });
      }

      const existingData = existingSnap.exists ? serializeTimestampFields(existingSnap.data() || {}) : null;
      const shouldRegenerateToken = body.regenerateShareToken === true;
      let shareToken;
      if (validated.isLinkOnly) {
        if (shouldRegenerateToken) {
          shareToken = generateCermatShareToken();
        } else if (isValidCermatShareToken(validated.shareToken)) {
          shareToken = validated.shareToken;
        } else if (isValidCermatShareToken(existingData?.shareToken)) {
          shareToken = existingData.shareToken;
        } else {
          shareToken = generateCermatShareToken();
        }
      }

      const testToSave = stripUndefinedDeep({
        ...validated,
        shareToken,
        createdBy: existingData?.createdBy || req.user.uid,
        createdAt: existingData?.createdAt || nowIso,
        updatedAt: nowIso,
      });

      await Promise.all([
        docRef.set(testToSave),
        db
          .collection(COLLECTION_CONFIG)
          .doc(DOC_CONFIG_CATALOG)
          .set({ seeded: true, updatedAt: nowIso }, { merge: true }),
      ]);

      return res.status(200).json({ test: testToSave });
    } catch (err) {
      console.error('[CERMAT Admin Update Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se uložit změny testu.' });
    }
  });

  app.delete('/api/admin/cermat-tests/:testId', requireAuth, requireTeacher, async (req, res) => {
    const rawTestId = String(req.params.testId || '').trim();
    if (!isValidCermatDocId(rawTestId)) {
      return res.status(400).json({ error: 'Neplatné ID testu.' });
    }

    const nowIso = new Date().toISOString();
    try {
      await Promise.all([
        db.collection(COLLECTION_TESTS).doc(rawTestId).delete(),
        db
          .collection(COLLECTION_CONFIG)
          .doc(DOC_CONFIG_CATALOG)
          .set({ seeded: true, updatedAt: nowIso }, { merge: true }),
      ]);
      return res.status(200).json({ deleted: true, id: rawTestId });
    } catch (err) {
      console.error('[CERMAT Admin Delete Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se smazat test.' });
    }
  });

  app.put('/api/admin/cermat-formulas', requireAuth, requireTeacher, async (req, res) => {
    const check = validateCermatFormulaSections(req.body?.sections);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const nowIso = new Date().toISOString();
    try {
      await db.collection(COLLECTION_FORMULAS).doc(DOC_FORMULAS_MATH).set({
        sections: check.value,
        updatedAt: nowIso,
        updatedBy: req.user.uid,
      });
      return res.status(200).json({ sections: check.value });
    } catch (err) {
      console.error('[CERMAT Admin Formulas Save Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se uložit přehled vzorců.' });
    }
  });

  // ===========================================================================
  // TEACHER-ONLY STUDENT ATTEMPTS & GRADING ENDPOINTS
  // ===========================================================================

  app.get('/api/admin/cermat-attempts', requireAuth, requireTeacher, async (req, res) => {
    const testIdFilter =
      typeof req.query?.testId === 'string' && req.query.testId.trim()
        ? req.query.testId.trim()
        : null;
    const uidFilter =
      typeof req.query?.uid === 'string' && req.query.uid.trim() ? req.query.uid.trim() : null;
    const statusFilter =
      req.query?.status === 'all' || req.query?.status === 'in_progress'
        ? req.query.status
        : 'submitted';

    try {
      const attemptsPromise = uidFilter
        ? db.collection(COLLECTION_ATTEMPTS).where('uid', '==', uidFilter).get()
        : testIdFilter
          ? db.collection(COLLECTION_ATTEMPTS).where('testId', '==', testIdFilter).get()
          : db.collection(COLLECTION_ATTEMPTS).get();

      const [attemptsSnap, testsSnap, usersSnap] = await Promise.all([
        attemptsPromise,
        db.collection(COLLECTION_TESTS).get(),
        db.collection(COLLECTION_USERS).get(),
      ]);

      const testsById = new Map();
      const testsSummary = [];
      for (const d of testsSnap.docs) {
        const data = serializeTimestampFields(d.data() || {});
        testsById.set(d.id, data);
        testsSummary.push({
          id: d.id,
          title: data.title || d.id,
          subject: data.subject || 'cj',
          year: data.year || 0,
          termLabel: data.termLabel || '',
          maxPoints: data.maxPoints || 50,
          hideResultsForStudents: Boolean(data.hideResultsForStudents),
        });
      }

      const usersById = new Map();
      for (const d of usersSnap.docs) {
        const data = d.data() || {};
        usersById.set(d.id, {
          name: data.name || data.displayName || data.email || 'Neznámý student',
          email: data.email || '',
          role: data.role || 'free',
        });
      }

      const attempts = [];
      for (const d of attemptsSnap.docs) {
        const raw = serializeTimestampFields(d.data() || {});
        if (statusFilter !== 'all' && raw.status !== statusFilter) continue;
        if (testIdFilter && raw.testId !== testIdFilter) continue;
        if (uidFilter && raw.uid !== uidFilter) continue;

        const student = usersById.get(raw.uid) || {
          name: raw.uid === 'guest' ? 'Nepřihlášený host' : raw.uid || 'Neznámý student',
          email: '',
          role: 'free',
        };
        const testMeta = testsById.get(raw.testId);

        attempts.push({
          id: d.id,
          ...raw,
          studentName: student.name,
          studentEmail: student.email,
          studentRole: student.role,
          testTitle: testMeta?.title || raw.testId || 'Neznámý test',
          testTermLabel: testMeta?.termLabel || '',
          testHideResultsForStudents: Boolean(testMeta?.hideResultsForStudents),
        });
      }

      attempts.sort(
        (a, b) =>
          toEpochMsSafe(b.submittedAt || b.updatedAt || b.startedAt) -
          toEpochMsSafe(a.submittedAt || a.updatedAt || a.startedAt)
      );

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({
        attempts: attempts.slice(0, 500),
        tests: sortCermatTests(testsSummary),
      });
    } catch (err) {
      console.error('[CERMAT Admin Attempts List Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst výsledky studentů.' });
    }
  });

  app.get('/api/admin/cermat-attempts/:attemptId', requireAuth, requireTeacher, async (req, res) => {
    const attemptId = String(req.params.attemptId || '').trim();
    if (!attemptId || !/^[A-Za-z0-9_-]{2,160}$/.test(attemptId)) {
      return res.status(400).json({ error: 'Neplatné ID pokusu.' });
    }

    try {
      const attemptSnap = await db.collection(COLLECTION_ATTEMPTS).doc(attemptId).get();
      if (!attemptSnap.exists) {
        return res.status(404).json({ error: 'Odevzdaný pokus nebyl nalezen.' });
      }
      const attempt = {
        id: attemptSnap.id,
        ...serializeTimestampFields(attemptSnap.data() || {}),
      };

      const [studentSnap, testSnap] = await Promise.all([
        attempt.uid && attempt.uid !== 'guest'
          ? db.collection(COLLECTION_USERS).doc(attempt.uid).get()
          : Promise.resolve(null),
        attempt.testId ? findCermatTestDoc(attempt.testId) : Promise.resolve(null),
      ]);

      const studentData = studentSnap?.exists ? studentSnap.data() || {} : null;
      const student = {
        uid: attempt.uid,
        name:
          studentData?.name ||
          studentData?.displayName ||
          studentData?.email ||
          (attempt.uid === 'guest' ? 'Nepřihlášený host' : attempt.uid),
        email: studentData?.email || '',
        role: studentData?.role || 'free',
      };

      const test = testSnap
        ? { id: testSnap.id, ...serializeTimestampFields(testSnap.data() || {}) }
        : null;

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ attempt, student, test });
    } catch (err) {
      console.error('[CERMAT Admin Attempt Detail Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se načíst detail odevzdaného testu.' });
    }
  });

  app.patch('/api/admin/cermat-attempts/:attemptId', requireAuth, requireTeacher, async (req, res) => {
    const attemptId = String(req.params.attemptId || '').trim();
    if (!attemptId || !/^[A-Za-z0-9_-]{2,160}$/.test(attemptId)) {
      return res.status(400).json({ error: 'Neplatné ID pokusu.' });
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const questionOverrides = isPlainObject(body.questionOverrides) ? body.questionOverrides : {};

    let teacherFeedback;
    if (body.teacherFeedback !== undefined) {
      if (body.teacherFeedback === null || body.teacherFeedback === '') {
        teacherFeedback = '';
      } else {
        const fbRes = validateSafeString(body.teacherFeedback, 'teacherFeedback', {
          required: false,
          maxLen: 2000,
          trim: true,
        });
        if (!fbRes.ok) return res.status(400).json({ error: fbRes.error });
        teacherFeedback = fbRes.value ?? '';
      }
    }

    try {
      const attemptRef = db.collection(COLLECTION_ATTEMPTS).doc(attemptId);
      const attemptSnap = await attemptRef.get();
      if (!attemptSnap.exists) {
        return res.status(404).json({ error: 'Odevzdaný pokus nebyl nalezen.' });
      }
      const attempt = {
        id: attemptSnap.id,
        ...serializeTimestampFields(attemptSnap.data() || {}),
      };

      const testSnap = attempt.testId ? await findCermatTestDoc(attempt.testId) : null;
      const fullTest = testSnap
        ? { id: testSnap.id, ...serializeTimestampFields(testSnap.data() || {}) }
        : null;

      const baseResults =
        attempt.questionResults && isPlainObject(attempt.questionResults)
          ? structuredClone(attempt.questionResults)
          : fullTest
            ? evaluateCermatTest(fullTest, attempt.answers || {}, attempt.selfAssessments || {})
                .questionResults
            : {};

      const questionsById = new Map();
      if (fullTest && Array.isArray(fullTest.questions)) {
        for (const q of fullTest.questions) {
          questionsById.set(q.id, q);
        }
      }

      for (const [qId, rawOverride] of Object.entries(questionOverrides)) {
        if (!isPlainObject(rawOverride)) {
          return res.status(400).json({ error: `Neplatná úprava u úlohy „${qId}“.` });
        }
        const existingEval = baseResults[qId];
        const qDef = questionsById.get(qId);
        if (!existingEval && !qDef) {
          return res.status(400).json({ error: `Úloha „${qId}“ nebyla v testu nalezena.` });
        }

        const maxPts = Number(qDef?.maxPoints ?? existingEval?.maxPoints ?? 0);
        const currentEval = existingEval || {
          questionId: qId,
          type: qDef.type,
          earnedPoints: 0,
          maxPoints: maxPts,
          status: 'unanswered',
        };

        if (rawOverride.earnedPoints !== undefined) {
          const pts = Number(rawOverride.earnedPoints);
          if (!Number.isFinite(pts) || pts < 0 || pts > maxPts) {
            return res.status(400).json({
              error: `Body u úlohy ${qDef?.displayNumber || qId} musí být v rozmezí 0–${maxPts}.`,
            });
          }
          const rounded = Math.round(pts * 100) / 100;
          if (currentEval.autoEarnedPoints === undefined) {
            currentEval.autoEarnedPoints = currentEval.earnedPoints;
          }
          currentEval.earnedPoints = rounded;
          currentEval.teacherAdjustedPoints = rounded;
          currentEval.status = deriveQuestionStatus(true, rounded, maxPts);
        }

        if (rawOverride.teacherNote !== undefined) {
          if (rawOverride.teacherNote === null || rawOverride.teacherNote === '') {
            delete currentEval.teacherNote;
          } else {
            const noteRes = validateSafeString(rawOverride.teacherNote, `teacherNote[${qId}]`, {
              required: false,
              maxLen: 1000,
              trim: true,
            });
            if (!noteRes.ok) return res.status(400).json({ error: noteRes.error });
            currentEval.teacherNote = noteRes.value;
          }
        }

        baseResults[qId] = currentEval;
      }

      let totalEarned = 0;
      for (const ev of Object.values(baseResults)) {
        totalEarned += Number(ev?.earnedPoints) || 0;
      }
      const maxScore = Number(fullTest?.maxPoints || attempt.maxScore || 50);
      const clampedScore = Math.max(0, Math.min(maxScore, Math.round(totalEarned * 100) / 100));
      const percentage = maxScore > 0 ? Math.round((clampedScore / maxScore) * 100) : 0;
      const nowIso = new Date().toISOString();

      let reviewerName = req.user.name || req.user.email || 'Učitel';
      try {
        const teacherDoc = await db.collection(COLLECTION_USERS).doc(req.user.uid).get();
        if (teacherDoc.exists) {
          const td = teacherDoc.data() || {};
          reviewerName = td.name || td.displayName || reviewerName;
        }
      } catch {
        // Fallback to token info
      }

      const updatedDoc = stripUndefinedDeep({
        ...attempt,
        questionResults: baseResults,
        score: clampedScore,
        maxScore,
        percentage,
        teacherFeedback:
          teacherFeedback !== undefined
            ? teacherFeedback || undefined
            : attempt.teacherFeedback || undefined,
        teacherReviewedAt: nowIso,
        teacherReviewedBy: req.user.uid,
        teacherReviewedByName: reviewerName,
        updatedAt: nowIso,
      });

      await attemptRef.set(updatedDoc);

      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ attempt: updatedDoc });
    } catch (err) {
      console.error('[CERMAT Admin Attempt Grade Update Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se uložit hodnocení učitele.' });
    }
  });

  app.delete('/api/admin/cermat-attempts/:attemptId', requireAuth, requireTeacher, async (req, res) => {
    const attemptId = String(req.params.attemptId || '').trim();
    if (!attemptId || !/^[A-Za-z0-9_-]{2,160}$/.test(attemptId)) {
      return res.status(400).json({ error: 'Neplatné ID pokusu.' });
    }

    try {
      const ref = db.collection(COLLECTION_ATTEMPTS).doc(attemptId);
      const snap = await ref.get();
      if (!snap.exists) {
        return res.status(404).json({ error: 'Odevzdaný pokus nebyl nalezen.' });
      }
      await ref.delete();
      return res.json({ deleted: true, id: attemptId });
    } catch (err) {
      console.error('[CERMAT Admin Attempt Delete Error]:', err);
      return res.status(500).json({ error: 'Nepodařilo se smazat odevzdaný pokus.' });
    }
  });
}
