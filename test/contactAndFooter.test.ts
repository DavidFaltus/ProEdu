import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveContactFormRecipient } from '../server/services/emailService.js';

const ROOT = process.cwd();

function readUtf8(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8').replace(/\r\n/g, '\n');
}

test('resolveContactFormRecipient reads CONTACT_FORM_EMAIL safely without hardcoded personal emails', () => {
  const prevContact = process.env.CONTACT_FORM_EMAIL;
  const prevAdmin = process.env.ADMIN_EMAIL;
  const prevBug = process.env.BUG_REPORT_EMAIL;

  try {
    delete process.env.CONTACT_FORM_EMAIL;
    delete process.env.ADMIN_EMAIL;
    delete process.env.BUG_REPORT_EMAIL;
    assert.equal(resolveContactFormRecipient(), '');

    process.env.BUG_REPORT_EMAIL = 'bugs@pro-edu.eu';
    assert.equal(resolveContactFormRecipient(), 'bugs@pro-edu.eu');

    process.env.ADMIN_EMAIL = 'admin@pro-edu.eu';
    assert.equal(resolveContactFormRecipient(), 'admin@pro-edu.eu');

    process.env.CONTACT_FORM_EMAIL = 'kontakt@pro-edu.eu';
    assert.equal(resolveContactFormRecipient(), 'kontakt@pro-edu.eu');

    // Rejects CRLF injection
    process.env.CONTACT_FORM_EMAIL = 'evil@test.cz\r\nBcc: victim@test.cz';
    assert.equal(resolveContactFormRecipient(), 'admin@pro-edu.eu');
  } finally {
    if (prevContact === undefined) delete process.env.CONTACT_FORM_EMAIL;
    else process.env.CONTACT_FORM_EMAIL = prevContact;
    if (prevAdmin === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdmin;
    if (prevBug === undefined) delete process.env.BUG_REPORT_EMAIL;
    else process.env.BUG_REPORT_EMAIL = prevBug;
  }
});

test('Contact page matches pro-edu.eu/contact details and submits to /api/contact', () => {
  const contactSrc = readUtf8('src/pages/Contact.tsx');
  assert.ok(contactSrc.includes('info@pro-edu.eu'));
  assert.ok(contactSrc.includes('Po – Pá: 8:00 – 17:00'));
  assert.ok(contactSrc.includes('Uralská 689/7, Bubeneč'));
  assert.ok(contactSrc.includes('160 00 Praha 6'));
  assert.ok(contactSrc.includes('24466883'));
  assert.ok(contactSrc.includes('C 441629'));
  assert.ok(contactSrc.includes('https://www.instagram.com/pro_edu.eu/'));
  assert.ok(!contactSrc.includes('+420 123 456 789'), 'Must remove placeholder phone number');
  assert.ok(contactSrc.includes("fetch('/api/contact'"), 'Contact form must submit to POST /api/contact');
});

test('Footer links to https://www.pro-edu.eu/ using logoProEdu.webp and public asset exists', () => {
  const footerSrc = readUtf8('src/components/common/Footer.tsx');
  assert.ok(footerSrc.includes('https://www.pro-edu.eu/'));
  assert.ok(footerSrc.includes('photo/logoProEdu.webp'));
  assert.ok(
    fs.existsSync(path.resolve(ROOT, 'public/photo/logoProEdu.webp')),
    'public/photo/logoProEdu.webp must exist for Vite build and Firebase Hosting'
  );
});

test('Server defines rate-limited POST /api/contact endpoint and .env.example documents CONTACT_FORM_EMAIL', () => {
  const serverSrc = readUtf8('server/index.js');
  const envExample = readUtf8('.env.example');

  assert.ok(serverSrc.includes("app.post('/api/contact', optionalAuth, contactFormLimiter"));
  assert.ok(serverSrc.includes('sendContactFormEmail('));
  assert.ok(envExample.includes('CONTACT_FORM_EMAIL='));
});
