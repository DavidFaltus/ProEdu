import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  Zap,
  ExternalLink,
  Mail,
  Phone,
  MapPin,
  Building2,
  Download,
  RefreshCw,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { PaymentLogosBar } from '../components/common/PaymentLogos';
import { InfoPinkIcon, CardGrayIcon } from '../components/common/CustomIcon';

const RECURRING_DOCX_HREF = `${import.meta.env.BASE_URL}legal/pravidla-opakovanych-plateb-proedu-premium.docx`;
const RECURRING_DOCX_DOWNLOAD_NAME = 'Pravidla opakovaných plateb (předplatné ProEdu Premium).docx';

export default function ShippingAndPayment() {
  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 space-y-8 text-[#1E1B18]">
      {/* Top Bar with Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/">
          <Button
            variant="ghost"
            className="gap-2 font-bold text-gray-600 hover:text-gray-900 rounded-2xl cursor-pointer"
          >
            <ArrowLeft size={18} />
            Zpět na hlavní stránku
          </Button>
        </Link>
        <span className="text-xs font-semibold text-gray-400">
          Aktualizováno 24. 11. 2026 • ProEdu, s.r.o.
        </span>
      </div>

      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-blue-200/70 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-100/50 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-pink-50 flex items-center justify-center font-bold">
                <InfoPinkIcon size={24} />
              </div>
              <span className="text-xs font-black uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                Informace o platbě a dodání
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight">
              Doprava a platba
            </h1>
            <p className="mt-2 text-sm text-gray-500 font-medium">
              Přehled způsobů úhrady, opakovaných plateb a doručení digitálních vzdělávacích služeb na portálu ProEducator.
            </p>
          </div>

          <a
            href={RECURRING_DOCX_HREF}
            download={RECURRING_DOCX_DOWNLOAD_NAME}
            className="inline-flex items-center justify-center gap-2 shrink-0 self-start px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
          >
            <Download size={16} />
            <span>Pravidla opakovaných plateb (.docx)</span>
          </a>
        </div>
      </div>

      {/* Content Cards */}
      <div className="space-y-6 text-sm leading-relaxed text-gray-700">
        {/* 1. Způsob dodání (Doprava) */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Zap size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>1. Doprava a způsob dodání služeb</span>
          </h2>
          <p>
            Veškeré služby, kurzy a digitální předplatné <strong>ProEdu Premium</strong> jsou poskytovány výhradně elektronicky formou přístupu do online vzdělávací platformy a živých online lekcí.
          </p>
          <div className="bg-[#FAF7F0] p-4 rounded-2xl border border-amber-200/70 space-y-1.5 text-gray-700">
            <div className="font-bold text-gray-900">Elektronické dodání (online zpřístupnění) — Zdarma (0 Kč)</div>
            <p className="text-xs sm:text-sm text-gray-600">
              Po úspěšném potvrzení online platby je přístup k zakoupenému digitálnímu obsahu nebo předplatnému aktivován <strong>okamžitě a automaticky</strong> ve vašem uživatelském účtu bez jakýchkoliv nákladů na dopravu či balné.
            </p>
          </div>
        </section>

        {/* 2. Poskytovatel platební brány */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <ShieldCheck size={20} className="text-blue-600 shrink-0 mt-1" />
            <span>2. Poskytovatel platební brány</span>
          </h2>
          <p>
            Online platby zajišťuje certifikovaná platební brána společnosti{' '}
            <strong>Comgate, a.s.</strong>, která je licencovanou platební institucí působící pod dohledem České národní banky. Údaje o kartě zadáváte výhradně na zabezpečené stránce platební brány v souladu se standardem PCI DSS a silným ověřením držitele karty (3D Secure) — poskytovatel číslo karty nevidí ani neukládá.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-200">
            <PaymentLogosBar />
            <a
              href="https://www.comgate.eu/cs/platebni-brana"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 underline"
            >
              <span>Více o platební bráně Comgate</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </section>

        {/* 3. Dostupné platební metody a opakované platby */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-5">
          <h2 className="text-xl font-bold text-gray-900">3. Platební metody a opakované platby</h2>

          {/* Platby kartou (výhradní metoda pro opakované předplatné) */}
          <div className="p-5 rounded-2xl bg-[#FAF7F0] border border-gray-200/80 space-y-3">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <h3 className="text-base font-bold text-gray-900 flex items-start gap-2.5">
                <CardGrayIcon size={20} className="shrink-0 mt-1" />
                <span>Platba platební kartou online (Visa, Mastercard, Apple Pay, Google Pay)</span>
              </h3>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                Okamžitá úhrada • CZK • Podpora předplatného
              </span>
            </div>
            <p className="text-gray-700">
              Platby za předplatné <strong>ProEdu Premium</strong> probíhají v českých korunách (CZK) prostřednictvím zabezpečené platební brány Comgate výhradně karetními platebními metodami (<strong>platební karta, Apple Pay nebo Google Pay</strong>), které umožňují bezpečné automatické obnovování předplatného každých 30 kalendářních dnů. Jednorázové bankovní převody, QR platby a odložené platby nejsou pro předplatné podporovány.
            </p>
            <p className="text-gray-700">
              Cena předplatného ProEdu Premium činí <strong>99 Kč za každých 30 kalendářních dnů</strong> (konečná cena včetně všech daní a poplatků; poskytovatel není plátcem DPH a platební brána si od zákazníka nic neúčtuje; za 365 dnů vychází přibližně 12,2 plateb, tj. zhruba 1 205 Kč ročně). První platba probíhá se silným ověřením držitele karty (např. 3D Secure) po udělení výslovných souhlasů a slouží k aktivaci automatického prodlužování o další 30denní období.
            </p>
            <p className="text-gray-700">
              Předplatné můžete <strong>kdykoli a bez udání důvodu zrušit bez jakýchkoliv storno poplatků</strong> — okamžitě v aplikaci v sekci <strong>Nastavení → Předplatné</strong> tlačítkem <em>„Zrušit předplatné“</em>, nebo e-mailem na{' '}
              <a href="mailto:info@pro-edu.eu" className="text-blue-700 font-bold hover:underline">
                info@pro-edu.eu
              </a>{' '}
              (zpracujeme nejpozději do 1 pracovního dne; doporučujeme zrušit alespoň 24 hodin před dalším stržením). Prémiový přístup zůstává aktivní do konce zaplaceného 30denního období a poté se účet přepne do režimu Free. Pokud automatické stržení selže, pokus zopakujeme nejvýše třikrát (2., 4. a 7. den) bez jakýchkoli poplatků navíc.
            </p>

            <div className="pt-2 border-t border-amber-200/60 flex flex-wrap items-center gap-3">
              <Link
                to="/pravidla-opakovanych-plateb"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-colors"
              >
                <RefreshCw size={14} />
                <span>Pravidla opakovaných plateb</span>
              </Link>
              <a
                href={RECURRING_DOCX_HREF}
                download={RECURRING_DOCX_DOWNLOAD_NAME}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 text-xs font-bold transition-colors"
              >
                <Download size={14} />
                <span>Stáhnout dokument (.docx)</span>
              </a>
              <a
                href="https://help.comgate.eu/v1/docs/cs/platby-kartou"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline ml-auto"
              >
                <span>Podrobný průvodce platbou kartou (Comgate Help)</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </section>

        {/* 4. Kontaktní údaje Comgate pro reklamace a dotazy k platbám */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Building2 size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>4. Kontaktní údaje poskytovatele platební brány (reklamace a dotazy k platbám)</span>
          </h2>
          <p className="text-gray-600">
            V případě technických dotazů k průběhu platby nebo při reklamaci nezaúčtované transakce na platební bráně se můžete obrátit přímo na podporu společnosti Comgate, a.s.:
          </p>

          <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200 space-y-2.5 text-sm">
            <div className="font-bold text-gray-900 text-base">Comgate, a.s.</div>
            <div className="flex items-start gap-2 text-gray-700">
              <MapPin size={16} className="text-gray-400 shrink-0 mt-0.5" />
              <span>Gočárova třída 1754 / 48b, Hradec Králové</span>
            </div>
            <div className="flex items-center gap-2 text-gray-700">
              <Mail size={16} className="text-gray-400 shrink-0" />
              <span>
                E-mail:{' '}
                <a href="mailto:podpora@comgate.cz" className="text-blue-700 font-bold hover:underline">
                  podpora@comgate.cz
                </a>
              </span>
            </div>
            <div className="flex items-center gap-2 text-gray-700">
              <Phone size={16} className="text-gray-400 shrink-0" />
              <span>
                Tel:{' '}
                <a href="tel:+420228224267" className="text-blue-700 font-bold hover:underline">
                  +420 228 224 267
                </a>
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-gray-100 flex flex-col gap-2.5 text-xs text-gray-500">
            <span>
              Dotazy, reklamace a žádosti ke službám ProEdu směřujte na{' '}
              <a href="mailto:info@pro-edu.eu" className="text-blue-700 font-bold hover:underline">
                info@pro-edu.eu
              </a>
              .
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <Link to="/pravidla-opakovanych-plateb" className="font-bold text-indigo-700 hover:underline">
                Pravidla opakovaných plateb &rarr;
              </Link>
              <Link to="/terms" className="font-bold text-amber-700 hover:underline">
                Obchodní podmínky &rarr;
              </Link>
              <Link to="/privacy" className="font-bold text-emerald-700 hover:underline">
                Zásady ochrany osobních údajů &rarr;
              </Link>
              <Link to="/contact" className="font-bold text-gray-700 hover:underline">
                Kontakt &rarr;
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
