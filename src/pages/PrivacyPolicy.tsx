import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  Building2,
  Lock,
  Eye,
  Clock,
  Scale,
  Video,
  Cookie,
  UserCheck,
  Download,
} from 'lucide-react';
import { TeamBlueIcon } from '../components/common/CustomIcon';
import { Button } from '../components/ui/button';

const DATA_CATEGORIES_ROWS = [
  {
    category: 'Identifikační',
    data: 'jméno a příjmení studenta i zákonného zástupce',
    purpose: 'uzavření a plnění smlouvy',
  },
  {
    category: 'Kontaktní',
    data: 'e-mail, telefon',
    purpose: 'odkazy na lekce, komunikace, potvrzení plateb',
  },
  {
    category: 'Účet',
    data: 'e-mail, heslo (uloženo zašifrovaně), datum registrace, IP adresa při přihlášení',
    purpose: 'přístup do aplikace, zabezpečení',
  },
  {
    category: 'Platební',
    data: 'stav a historie plateb, poslední čtyři číslice karty, identifikátor pro opakované platby',
    purpose: 'zpracování plateb a předplatného, účetnictví',
  },
  {
    category: 'Údaje z formulářů',
    data: 'poptávaný kurz, preferované termíny, poznámky',
    purpose: 'vyřízení objednávky či konzultace',
  },
  {
    category: 'Provozní',
    data: 'záznamy o účasti na lekcích',
    purpose: 'kontrola čerpání kurzu',
  },
  {
    category: 'Studijní (Premium)',
    data: 'výsledky procvičování, studijní karty, statistiky',
    purpose: 'poskytování analytiky v ProEdu Premium',
  },
  {
    category: 'Záznamy lekcí',
    data: 'obraz, hlas a textové příspěvky ze skupinových lekcí',
    purpose: 'studijní záznam, náhrada absence',
  },
  {
    category: 'Cookies',
    data: 'informace o pohybu na webu a v aplikaci, identifikátor zařízení nebo prohlížeče',
    purpose: 'analytika po udělení souhlasu',
  },
] as const;

const RECIPIENTS_ROWS = [
  {
    recipient: 'Lektoři',
    purpose: 'jméno a e-mail studenta pro vedení výuky a komunikaci',
    transfer: 'ne',
  },
  {
    recipient: 'Comgate a.s.',
    purpose:
      'platební brána, zpracování plateb kartou, Apple Pay a Google Pay, uložení karty pro opakované platby; údaje o kartě zpracovává jako samostatný správce nebo zpracovatel podle svých zásad',
    transfer: 'ne',
  },
  {
    recipient: 'Formspree, Inc.',
    purpose: 'webové formuláře (registrace, žádosti o konzultaci)',
    transfer: 'ano, USA; standardní smluvní doložky a EU-US Data Privacy Framework',
  },
  {
    recipient: 'Google Ireland Ltd. / Google LLC',
    purpose:
      'Google Firebase (Authentication pro přihlašování, Cloud Firestore pro ukládání dat aplikace, Hosting, Firebase Analytics), Google Cloud, Google Meet a uložení nahrávek, Google Analytics. Data ve Firestore jsou uložena v regionu Evropa (europe-west)',
    transfer: 'možné, USA; standardní smluvní doložky a EU-US Data Privacy Framework',
  },
  {
    recipient: 'Poskytovatelé účetních, daňových a IT služeb',
    purpose: 'vedení účetnictví a provoz systémů',
    transfer: 'ne',
  },
] as const;

const RETENTION_ROWS = [
  {
    data: 'Údaje ke smlouvě a registraci',
    retention: 'po dobu kurzu a 3 roky po jeho skončení (promlčecí lhůta)',
  },
  {
    data: 'Účet a studijní data v Premium',
    retention:
      'po dobu trvání účtu; po zrušení účtu nebo na vaši žádost do 90 dnů smažeme nebo anonymizujeme',
  },
  {
    data: 'Videozáznamy lekcí',
    retention: '30 dnů od konání lekce, poté smazání',
  },
  {
    data: 'Formuláře bez následné objednávky',
    retention: '6 měsíců',
  },
  {
    data: 'Cookies a analytika',
    retention:
      'podle nastavení Google Analytics a Firebase Analytics (obvykle 2 až 14 měsíců) nebo do odvolání souhlasu',
  },
] as const;

export default function PrivacyPolicy() {
  const docxHref = `${import.meta.env.BASE_URL}legal/zasady-ochrany-osobnich-udaju-gdpr-proedu.docx`;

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
          Účinnost od 24. 11. 2026
        </span>
      </div>

      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-emerald-200/60 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-100/50 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative flex flex-col gap-5">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <ShieldCheck size={20} />
              </div>
              <span className="text-xs font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                Ochrana soukromí
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight">
              Zásady ochrany osobních údajů (GDPR) ProEdu, s. r. o.
            </h1>
            <p className="mt-2 text-sm text-gray-500 font-medium">
              Účinnost od 24. 11. 2026 | ProEdu, s.r.o.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={docxHref}
              download="Zásady ochrany osobních údajů (GDPR) ProEdu.docx"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition-colors"
            >
              <Download size={16} />
              Stáhnout dokument (.docx)
            </a>
          </div>
        </div>
      </div>

      {/* Intro Box */}
      <div className="bg-[#FAF7F0] p-6 rounded-3xl border border-gray-200/70 text-sm sm:text-base text-gray-700 leading-relaxed font-medium">
        Společnost ProEdu, s.r.o. respektuje vaše soukromí. Tyto zásady vysvětlují, jak
        zpracováváme a chráníme osobní údaje podle nařízení (EU) 2016/679 (GDPR) a zákona
        č. 110/2019 Sb. Účinnost od 24. 11. 2026.
      </div>

      {/* Content Sections */}
      <div className="space-y-6 text-sm leading-relaxed text-gray-700">
        {/* 1. Správce a kontakt */}
        <section
          id="clanek-1"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Building2 size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>1. Správce a kontakt</span>
          </h2>
          <p>
            Správcem osobních údajů je ProEdu, s.r.o., IČO 24466883, se sídlem Uralská
            689/7, Bubeneč, 160 00 Praha 6. Kontakt pro dotazy a uplatnění práv:{' '}
            <a
              href="mailto:info@pro-edu.eu"
              className="font-bold text-emerald-700 hover:underline"
            >
              info@pro-edu.eu
            </a>
            . Pověřence pro ochranu osobních údajů jsme nejmenovali, protože to zákon
            nevyžaduje.
          </p>
        </section>

        {/* 2. Jaké údaje zpracováváme a proč */}
        <section
          id="clanek-2"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Eye size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>2. Jaké údaje zpracováváme a proč</span>
          </h2>
          <p>
            Zpracováváme jen údaje, které potřebujeme k poskytnutí doučování a digitálního
            obsahu.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-emerald-200/60">
            <table className="w-full min-w-[540px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FAF7F0] border-b border-emerald-200/60 text-gray-900">
                  <th className="py-3 px-4 font-bold w-1/4">Kategorie</th>
                  <th className="py-3 px-4 font-bold w-2/5">Údaje</th>
                  <th className="py-3 px-4 font-bold">Účel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70 bg-white">
                {DATA_CATEGORIES_ROWS.map((row) => (
                  <tr key={row.category} className="align-top hover:bg-[#FAF7F0]/50">
                    <td className="py-3 px-4 font-semibold text-gray-900">
                      {row.category}
                    </td>
                    <td className="py-3 px-4 text-gray-700">{row.data}</td>
                    <td className="py-3 px-4 text-gray-700">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Údaje o platební kartě (číslo, platnost, CVC) zadáváte přímo u platební brány
            Comgate. My je nevidíme ani neukládáme. Adresu trvalého bydliště nebo bankovní
            spojení od vás vyžadujeme jen tehdy, když si dohodnete platbu fakturou nebo
            převodem. Data aplikace (uživatelské účty a přihlášení, studijní data a údaje o
            předplatném) ukládáme ve službě Google Firebase (Authentication, Cloud
            Firestore, Hosting).
          </p>
        </section>

        {/* 3. Právní základ zpracování */}
        <section
          id="clanek-3"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Scale size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>3. Právní základ zpracování</span>
          </h2>
          <p>
            3.1. <strong>Plnění smlouvy</strong> (čl. 6 odst. 1 písm. b GDPR): uzavření a
            plnění smlouvy o vzdělávacích službách a digitálním obsahu, včetně bezplatné
            úvodní konzultace, zpracování plateb a předplatného.
          </p>
          <p>
            3.2. <strong>Právní povinnost</strong> (čl. 6 odst. 1 písm. c GDPR): vedení
            účetnictví, vystavování dokladů a plnění dalších zákonných povinností.
          </p>
          <p>
            3.3. <strong>Oprávněný zájem</strong> (čl. 6 odst. 1 písm. f GDPR): ochrana
            právních nároků, zabezpečení účtů a prevence zneužití, vnitřní administrativa a
            základní analytika výuky. Zájem jsme zvážili proti vašim právům a můžete proti
            němu vznést námitku (článek 8).
          </p>
          <p>
            3.4. <strong>Souhlas</strong> (čl. 6 odst. 1 písm. a GDPR): analytické a
            marketingové cookies a případně záznam obrazu a hlasu studenta (článek 4).
            Souhlas můžete kdykoli odvolat, aniž by tím byla dotčena zákonnost zpracování
            před odvoláním.
          </p>
          <p>
            3.5. Poskytnutí údajů potřebných ke smlouvě a k účetním povinnostem je smluvním,
            resp. zákonným požadavkem. Bez nich nemůžeme službu poskytnout. Rozhodování ani
            profilování, které by pro vás mělo právní nebo obdobně významné účinky,
            neprovádíme.
          </p>
        </section>

        {/* 4. Nahrávání skupinových lekcí a údaje nezletilých */}
        <section
          id="clanek-4"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Video size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>4. Nahrávání skupinových lekcí a údaje nezletilých</span>
          </h2>
          <p>
            4.1. <strong>Účel.</strong> Skupinové lekce nahráváme, aby účastníci kurzu měli
            studijní záznam k opakování a náhradu za absenci.
          </p>
          <p>
            4.2. <strong>Co záznam zachycuje.</strong> Primárně výklad lektora a sdílenou
            obrazovku. Obraz a hlas studenta se zachytí jen tehdy, když si student zapne
            kameru nebo mikrofon.
          </p>
          <p>
            4.3. <strong>Právní základ a možnost nebýt nahrán.</strong> Záznam obrazu a
            hlasu studenta pořizujeme na základě souhlasu, který student vyjádří aktivním
            zapnutím kamery nebo mikrofonu po upozornění na nahrávání. U studentů mladších
            18 let tento souhlas uděluje a za něj odpovídá zákonný zástupce. Kdo nechce být
            zachycen, nechá kameru i mikrofon vypnuté a dotazy klade textovým chatem.
            Studentovi tím nevznikne žádná nevýhoda. Souhlas lze odvolat; záznam, na kterém
            je student zachycen, pak na žádost smažeme dříve.
          </p>
          <p>
            4.4. <strong>Dostupnost.</strong> Záznamy jsou zpřístupněny jen registrovaným
            účastníkům daného kurzu na 30 dnů a je zakázáno je stahovat a šířit.
          </p>
          <p>
            4.5. <strong>Údaje nezletilých.</strong> Smlouvu uzavírá a práva subjektu údajů
            za studenta mladšího 18 let uplatňuje zákonný zástupce. Zpracováváme jen údaje
            nezbytné pro výuku a nepoužíváme je k cílenému marketingu.
          </p>
        </section>

        {/* 5. Příjemci, zpracovatelé a předávání do třetích zemí */}
        <section
          id="clanek-5"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <TeamBlueIcon size={22} className="shrink-0 mt-1" />
            <span>5. Příjemci, zpracovatelé a předávání do třetích zemí</span>
          </h2>
          <p>
            Osobní údaje neprodáváme. K provozu využíváme tyto příjemce a zpracovatele:
          </p>
          <div className="overflow-x-auto rounded-2xl border border-emerald-200/60">
            <table className="w-full min-w-[560px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FAF7F0] border-b border-emerald-200/60 text-gray-900">
                  <th className="py-3 px-4 font-bold w-1/4">Příjemce</th>
                  <th className="py-3 px-4 font-bold w-1/2">K čemu slouží</th>
                  <th className="py-3 px-4 font-bold">Předání mimo EU</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70 bg-white">
                {RECIPIENTS_ROWS.map((row) => (
                  <tr key={row.recipient} className="align-top hover:bg-[#FAF7F0]/50">
                    <td className="py-3 px-4 font-semibold text-gray-900">
                      {row.recipient}
                    </td>
                    <td className="py-3 px-4 text-gray-700">{row.purpose}</td>
                    <td className="py-3 px-4 text-gray-700">{row.transfer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Údaje můžeme dále předat orgánům veřejné moci, pokud to ukládá zákon.
          </p>
        </section>

        {/* 6. Cookies a analytika */}
        <section
          id="clanek-6"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Cookie size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>6. Cookies a analytika</span>
          </h2>
          <p>
            6.1. Web používá nezbytné cookies, bez kterých nefunguje, a po vašem souhlasu
            analytické nástroje Google Analytics (web) a Firebase Analytics (aplikace) k
            měření návštěvnosti a chování uživatelů. Pro přihlášení do aplikace používáme
            technicky nezbytné úložiště prohlížeče (Firebase Authentication), které souhlas
            nevyžaduje.
          </p>
          <p>
            6.2. Data z Google Analytics a Firebase Analytics jsou pseudonymizovaná,
            nepoužíváme je k vaší přímé identifikaci.
          </p>
          <p>
            6.3. Nepovinné cookies spouštíme až po vašem aktivním souhlasu v cookies liště
            při první návštěvě.
          </p>
          <p>
            6.4. Souhlas můžete kdykoli změnit nebo odvolat v nastavení cookies lišty nebo
            smazáním cookies v prohlížeči.
          </p>
        </section>

        {/* 7. Doba uchování údajů */}
        <section
          id="clanek-7"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Clock size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>7. Doba uchování údajů</span>
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-emerald-200/60">
            <table className="w-full min-w-[480px] text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#FAF7F0] border-b border-emerald-200/60 text-gray-900">
                  <th className="py-3 px-4 font-bold w-2/5">Údaje</th>
                  <th className="py-3 px-4 font-bold">Doba uchování</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/70 bg-white">
                {RETENTION_ROWS.map((row) => (
                  <tr key={row.data} className="align-top hover:bg-[#FAF7F0]/50">
                    <td className="py-3 px-4 font-semibold text-gray-900">{row.data}</td>
                    <td className="py-3 px-4 text-gray-700">{row.retention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 8. Vaše práva */}
        <section
          id="clanek-8"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <UserCheck size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>8. Vaše práva</span>
          </h2>
          <p>Máte tato práva:</p>
          <ul className="space-y-2 list-disc pl-5">
            <li>
              <strong>přístup</strong> k údajům a jejich kopii,
            </li>
            <li>
              <strong>opravu</strong> nepřesných a doplnění neúplných údajů,
            </li>
            <li>
              <strong>výmaz</strong>, pokud údaje již nejsou potřeba nebo odvoláte souhlas,
            </li>
            <li>
              <strong>omezení zpracování</strong> a <strong>přenositelnost</strong> údajů,
            </li>
            <li>
              <strong>námitku</strong> proti zpracování z oprávněného zájmu,
            </li>
            <li>
              <strong>odvolání souhlasu</strong> kdykoli, bez vlivu na dřívější zpracování,
            </li>
            <li>
              <strong>stížnost</strong> u Úřadu pro ochranu osobních údajů, Pplk. Sochora
              27, 170 00 Praha 7,{' '}
              <a
                href="https://www.uoou.cz"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700 font-bold hover:underline"
              >
                www.uoou.cz
              </a>
              .
            </li>
          </ul>
          <p>
            Žádosti zasílejte na{' '}
            <a
              href="mailto:info@pro-edu.eu"
              className="font-bold text-emerald-700 hover:underline"
            >
              info@pro-edu.eu
            </a>
            . Odpovíme do jednoho měsíce od doručení; ve složitých případech můžeme lhůtu
            prodloužit a předem vás o tom informujeme. Za nezletilého studenta práva
            uplatňuje zákonný zástupce.
          </p>
        </section>

        {/* 9. Zabezpečení údajů a změny zásad */}
        <section
          id="clanek-9"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3"
        >
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Lock size={20} className="text-emerald-600 shrink-0 mt-1" />
            <span>9. Zabezpečení údajů a změny zásad</span>
          </h2>
          <p>
            9.1. Údaje chráníme přiměřenými technickými a organizačními opatřeními:
            šifrovaným přenosem (HTTPS), silnými hesly, dvoufázovým ověřením přístupů,
            řízenými přístupovými právy lektorů a šifrovanými úložišti. O porušení
            zabezpečení, které by pro vás znamenalo vysoké riziko, vás bez zbytečného
            odkladu informujeme.
          </p>
          <p>
            9.2. Tyto zásady můžeme aktualizovat. Aktuální znění je vždy na webu s uvedeným
            datem účinnosti, o podstatných změnách vás budeme informovat e-mailem.
          </p>

          <div className="pt-4 border-t border-gray-100 flex flex-col gap-3 text-xs text-gray-500">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Účinnost od 24. 11. 2026 | ProEdu, s.r.o.</span>
              <a
                href={docxHref}
                download="Zásady ochrany osobních údajů (GDPR) ProEdu.docx"
                className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline"
              >
                <Download size={14} />
                Stáhnout dokument (.docx)
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
              <Link to="/terms" className="font-bold text-emerald-700 hover:underline">
                Obchodní podmínky &rarr;
              </Link>
              <Link
                to="/pravidla-opakovanych-plateb"
                className="font-bold text-emerald-700 hover:underline"
              >
                Pravidla opakovaných plateb &rarr;
              </Link>
              <Link
                to="/doprava-a-platba"
                className="font-bold text-emerald-700 hover:underline"
              >
                Doprava a platba &rarr;
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
