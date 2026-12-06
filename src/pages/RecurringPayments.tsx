import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  RefreshCw,
  CreditCard,
  CheckCircle2,
  Bell,
  AlertTriangle,
  Tag,
  XCircle,
  RotateCcw,
  ShieldCheck,
  Scale,
  FileText,
} from 'lucide-react';
import { Button } from '../components/ui/button';

const DOCX_HREF = `${import.meta.env.BASE_URL}legal/pravidla-opakovanych-plateb-proedu-premium.docx`;
const DOCX_DOWNLOAD_NAME = 'Pravidla opakovaných plateb (předplatné ProEdu Premium).docx';

export default function RecurringPayments() {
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
          Účinné od 24. 11. 2026 • ProEdu, s.r.o.
        </span>
      </div>

      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-indigo-200/70 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-100/50 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                <RefreshCw size={20} />
              </div>
              <span className="text-xs font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
                Právní dokument • Předplatné
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight">
              Pravidla opakovaných plateb (předplatné ProEdu Premium)
            </h1>
            <p className="mt-2 text-sm text-gray-500 font-medium">
              Účinné od 24. 11. 2026 | ProEdu, s.r.o.
            </p>
          </div>

          <a
            href={DOCX_HREF}
            download={DOCX_DOWNLOAD_NAME}
            className="inline-flex items-center justify-center gap-2 shrink-0 self-start px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
          >
            <Download size={16} />
            <span>Stáhnout dokument (.docx)</span>
          </a>
        </div>
      </div>

      {/* Content Cards */}
      <div className="space-y-6 text-sm leading-relaxed text-gray-700">
        {/* 1. Úvodní ustanovení a vymezení pojmů */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <FileText size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>1. Úvodní ustanovení a vymezení pojmů</span>
          </h2>
          <p>
            1.1. Tato pravidla upravují opakované platby za digitální předplatné ProEdu Premium, které poskytuje ProEdu, s.r.o., IČO 24466883, se sídlem Uralská 689/7, Bubeneč, 160 00 Praha 6, zapsaná v obchodním rejstříku vedeném Městským soudem v Praze, oddíl C, vložka 441629 (dále jen „poskytovatel“).
          </p>
          <p>
            1.2. Pravidla jsou nedílnou součástí{' '}
            <Link to="/terms" className="text-indigo-700 font-semibold hover:underline">
              Obchodních podmínek
            </Link>{' '}
            poskytovatele. Pokud se týkají předplatného, mají při rozporu přednost před obecným zněním Obchodních podmínek.
          </p>
          <p>1.3. V těchto pravidlech znamená:</p>
          <ul className="list-disc pl-5 space-y-2 text-gray-700">
            <li>
              <strong>Zákazník</strong>: spotřebitel, který si předplatné objednal. U studenta mladšího 18 let je zákazníkem jeho zákonný zástupce.
            </li>
            <li>
              <strong>Předplatné</strong>: časově omezený přístup k prémiovému digitálnímu obsahu ProEdu Premium (neomezené procvičování CERMAT testů, vysvětlení krok za krokem, studijní karty a analytika).
            </li>
            <li>
              <strong>Předplatné období</strong>: 30 kalendářních dnů, na které je zaplacena jedna platba.
            </li>
            <li>
              <strong>Opakovaná platba</strong>: automatické stržení ceny z platební karty uložené u platební brány pro další předplatné období.
            </li>
            <li>
              <strong>Platební brána</strong>: zabezpečená služba Comgate, kterou provozuje Comgate a.s., licencovaná platební instituce pod dohledem ČNB.
            </li>
            <li>
              <strong>Režim Free</strong>: bezplatný přístup k základním funkcím platformy bez prémiového obsahu.
            </li>
          </ul>
        </section>

        {/* 2. Předmět, cena a frekvence plateb */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <CreditCard size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>2. Předmět, cena a frekvence plateb</span>
          </h2>
          <p>
            2.1. Cena předplatného ProEdu Premium je <strong>99 Kč za každých 30 kalendářních dnů</strong>. Cena zahrnuje všechny daně a poplatky. Poskytovatel není plátcem DPH a platební brána si za platbu od zákazníka nic neúčtuje.
          </p>
          <p>
            2.2. Předplatné je smlouva na dobu neurčitou. Prodlužuje se automaticky o další 30denní období, dokud ho zákazník nezruší (článek 7).
          </p>
          <p>
            2.3. Další platba se strhává vždy 30 dnů po předchozí úspěšné platbě. Protože 30 dnů neodpovídá kalendářnímu měsíci, datum stržení se postupně posouvá. Příklad: první platba 17. 11. 2026, druhá 17. 12. 2026, třetí 16. 1. 2027.
          </p>
          <p>
            2.4. Při pravidelném placení každých 30 dnů vychází za 365 dnů přibližně 12,2 plateb, tedy zhruba 1 205 Kč ročně. Zákazník je o tom informován před zahájením předplatného.
          </p>
          <p>
            2.5. Platby se provádějí v českých korunách (CZK). Platit lze platební kartou, Apple Pay nebo Google Pay přes platební bránu Comgate.
          </p>
        </section>

        {/* 3. Uzavření smlouvy, první platba a souhlas s opakovanými platbami */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <CheckCircle2 size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>3. Uzavření smlouvy, první platba a souhlas s opakovanými platbami</span>
          </h2>
          <p>
            3.1. Před odesláním objednávky zákazníkovi zobrazíme na jednom místě: název služby, cenu 99 Kč za 30 dnů, informaci o automatickém obnovování, způsob zrušení a odkaz na Obchodní podmínky a tato pravidla.
          </p>
          <p>
            3.2. Objednávku zákazník odešle tlačítkem s jednoznačným označením, například „Objednat s povinností platby“. Smlouva vzniká potvrzením objednávky poskytovatelem na e-mail zákazníka.
          </p>
          <p>
            3.3. Před první platbou musí zákazník zaškrtnout dvě samostatná, předem nezaškrtnutá pole:
          </p>
          <ul className="list-disc pl-5 space-y-2 bg-[#FAF7F0] p-4 rounded-2xl border border-indigo-200/60 text-gray-800">
            <li>
              „Souhlasím s uložením platební karty u platební brány Comgate a s automatickým strháváním 99 Kč každých 30 dnů, dokud předplatné nezruším.“
            </li>
            <li>
              „Žádám o okamžité zpřístupnění digitálního obsahu a beru na vědomí, že jeho zpřístupněním ztrácím právo odstoupit od smlouvy do 14 dnů.“
            </li>
          </ul>
          <p>3.4. Bez obou souhlasů nelze předplatné objednat.</p>
          <p>
            3.5. První platba se provádí s ověřením držitele karty (silné ověření, například 3D Secure). Po jejím úspěšném provedení se zákazníkovi ihned zpřístupní prémiový obsah a e-mailem mu odešleme potvrzení o objednávce, tato pravidla a návod na zrušení v trvalé podobě.
          </p>
          <p>
            3.6. Údaje o kartě zadává zákazník výhradně na stránce platební brány. Poskytovatel číslo karty nevidí ani neukládá.
          </p>
        </section>

        {/* 4. Průběh opakovaných plateb a informování zákazníka */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Bell size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>4. Průběh opakovaných plateb a informování zákazníka</span>
          </h2>
          <p>
            4.1. Každá další platba se strhává automaticky bez nového zadávání údajů o kartě. Poskytovatel strhne vždy jen částku podle článku 2, nikdy jinou.
          </p>
          <p>4.2. Zákazník dostává e-mailem:</p>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
            <li>
              <strong>potvrzení o platbě</strong> s dokladem po každé úspěšné platbě;
            </li>
            <li>
              <strong>oznámení o neúspěšné platbě</strong> podle článku 5.
            </li>
          </ul>
          <p>
            4.3. Přehled předplatného (stav, datum další platby, historie plateb) je dostupný v aplikaci v sekci Nastavení → Předplatné.
          </p>
          <p>
            4.4. Souhlas s opakovanými platbami platí, dokud ho zákazník neodvolá zrušením předplatného nebo odebráním karty. Odvolání souhlasu nezakládá povinnost platit jakékoli poplatky.
          </p>
        </section>

        {/* 5. Neúspěšná platba */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <AlertTriangle size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>5. Neúspěšná platba</span>
          </h2>
          <p>
            5.1. Pokud stržení selže (nedostatek prostředků, vypršení nebo zablokování karty, zamítnutí bankou), pošleme zákazníkovi e-mail s důvodem, pokud ho brána sdělí, a s odkazem na změnu platební karty.
          </p>
          <p>
            5.2. Platbu zkusíme zopakovat nejvýše třikrát, a to 2., 4. a 7. den po původním termínu. Opakované pokusy provedeme jen na stejnou částku 99 Kč. Za neúspěšný pokus se neúčtují žádné poplatky ani úroky.
          </p>
          <p>
            5.3. Do úspěšného stržení, nejdéle však do posledního pokusu, zůstává prémiový přístup aktivní. Pokud se platbu nepodaří strhnout ani při posledním pokusu, předplatné se ukončí a účet se přepne do režimu Free. Zákazník o tom dostane e-mail.
          </p>
          <p>
            5.4. Zákazník může kdykoli v průběhu lhůty podle odstavce 5.2 změnit kartu nebo zaplatit ručně. Předplatné se tak obnoví bez zpětného doúčtování za dobu, kdy přístup nebyl aktivní.
          </p>
        </section>

        {/* 6. Změna ceny nebo podmínek */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Tag size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>6. Změna ceny nebo podmínek</span>
          </h2>
          <p>
            6.1. Poskytovatel může cenu předplatného nebo tato pravidla změnit pouze pro budoucí předplatná období.
          </p>
          <p>
            6.2. O změně informujeme zákazníka e-mailem nejméně 30 dnů před prvním stržením podle nové ceny. Oznámení uvádí novou cenu, datum účinnosti a způsob zrušení.
          </p>
          <p>
            6.3. Zákazník může předplatné do data účinnosti změny zrušit bez jakýchkoli nákladů. Pokud předplatné nezruší, platí od dalšího předplatného období nová cena. Již zaplacené období se změna netýká.
          </p>
          <p>
            6.4. Částku vyšší než zákazníkem odsouhlasená cena nebo částku uvedenou v oznámení podle odstavce 6.2 poskytovatel nestrhne.
          </p>
        </section>

        {/* 7. Zrušení předplatného */}
        <section id="zruseni" className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-200/80 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <XCircle size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>7. Zrušení předplatného</span>
          </h2>
          <p>
            7.1. Zákazník může předplatné kdykoli a bez udání důvodu zrušit, a to:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
            <li>
              v aplikaci v sekci Nastavení → Předplatné tlačítkem „Zrušit předplatné“, nebo
            </li>
            <li>
              e-mailem na{' '}
              <a href="mailto:info@pro-edu.eu" className="text-indigo-700 font-bold hover:underline">
                info@pro-edu.eu
              </a>{' '}
              ze své registrované adresy.
            </li>
          </ul>
          <p>
            7.2. Zrušení v aplikaci se projeví okamžitě. E-mailové zrušení zpracujeme nejpozději do 1 pracovního dne. Doporučujeme zrušit alespoň 24 hodin před dalším stržením. Pokud zrušení doručené včas přesto neproběhne a platba se strhne, vrátíme ji podle článku 8.
          </p>
          <p>
            7.3. Zrušení se týká následujících plateb. Prémiový přístup zůstává aktivní do konce již zaplaceného 30denního období. Poté se účet automaticky přepne do režimu Free a další platby se nestrhnou.
          </p>
          <p>
            7.4. Za zrušení se neúčtují žádné storno poplatky. Za nevyužitou část již zaplaceného období se peníze nevracejí, pokud nejde o případy podle článku 8.
          </p>
          <p>
            7.5. Poskytovatel může předplatné ukončit, pokud zákazník závažně poruší Obchodní podmínky (zejména zákaz sdílení přístupu a obsahu). Již zaplacené nevyužité období se v takovém případě vrátí poměrně, pokud k ukončení nedošlo pro hrubé porušení pravidel.
          </p>
        </section>

        {/* 8. Odstoupení od smlouvy a vrácení peněz */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <RotateCcw size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>8. Odstoupení od smlouvy a vrácení peněz</span>
          </h2>
          <p>
            8.1. Zákazník je spotřebitel a má obecně právo odstoupit od smlouvy do 14 dnů od jejího uzavření bez udání důvodu.
          </p>
          <p>
            8.2. Pokud zákazník při objednávce výslovně požádal o okamžité zpřístupnění digitálního obsahu a potvrdil, že tím ztrácí právo na odstoupení (odstavec 3.3), právo odstoupit po zpřístupnění obsahu zaniká.
          </p>
          <p>
            8.3. Pokud zákazník toto potvrzení neudělil, může od smlouvy odstoupit do 14 dnů. Za dobu do odstoupení, kdy měl obsah zpřístupněn, zaplatí poměrnou část ceny. Odstoupit lze e-mailem na{' '}
            <a href="mailto:info@pro-edu.eu" className="text-indigo-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            ; zákazník může použít vzorový formulář, který mu na vyžádání zašleme.
          </p>
          <p>8.4. Poskytovatel vrátí peníze vždy, pokud:</p>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
            <li>strhl platbu po zrušení předplatného, které bylo doručeno včas (odstavec 7.2),</li>
            <li>strhl platbu dvakrát za totéž období nebo ve vyšší částce než sjednané,</li>
            <li>platba proběhla bez platného souhlasu zákazníka,</li>
            <li>
              obsah nebyl po zaplacení zpřístupněn z důvodu na straně poskytovatele a nepodařilo se to napravit do 5 pracovních dnů.
            </li>
          </ul>
          <p>
            8.5. Peníze vracíme na stejnou platební kartu, ze které byla platba provedena, nejpozději do 14 dnů od uznání nároku. Doba připsání na účet závisí na bance zákazníka.
          </p>
          <p>
            8.6. Před zahájením reklamačního řízení u banky (chargeback) prosíme zákazníka, aby nás kontaktoval na{' '}
            <a href="mailto:info@pro-edu.eu" className="text-indigo-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            , abychom problém vyřešili rychleji.
          </p>
        </section>

        {/* 9. Platební karta, bezpečnost a osobní údaje */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <ShieldCheck size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>9. Platební karta, bezpečnost a osobní údaje</span>
          </h2>
          <p>
            9.1. Údaje o platební kartě zpracovává a uchovává platební brána Comgate v souladu s pravidly karetních asociací a standardem PCI DSS. Poskytovatel dostává od brány jen potvrzení o platbě, poslední čtyři číslice karty, datum platnosti a identifikátor, který umožňuje opakované platby.
          </p>
          <p>
            9.2. Kartu lze u platební brány odebrat zrušením předplatného, případně na žádost zaslanou na{' '}
            <a href="mailto:info@pro-edu.eu" className="text-indigo-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            . Poskytovatel zajistí, aby po zrušení nebyla karta k dalším platbám použita.
          </p>
          <p>
            9.3. Osobní údaje zpracováváme podle dokumentu{' '}
            <Link to="/privacy" className="text-indigo-700 font-semibold hover:underline">
              Zásady ochrany osobních údajů
            </Link>
            . Platební údaje a doklady o platbách uchováváme po dobu, kterou nám ukládají účetní a daňové předpisy. Společnost Comgate a.s. zpracovává údaje o kartě jako samostatný správce nebo zpracovatel podle svých vlastních zásad.
          </p>
          <p>
            9.4. Zákazník nesmí svůj přístup ani přihlašovací údaje sdílet s dalšími osobami.
          </p>
        </section>

        {/* 10. Kontakt, reklamace a řešení sporů; závěrečná ustanovení */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h2 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Scale size={20} className="text-indigo-600 shrink-0 mt-1" />
            <span>10. Kontakt, reklamace a řešení sporů; závěrečná ustanovení</span>
          </h2>
          <p>
            10.1. Dotazy, reklamace i žádosti týkající se předplatného zasílejte na{' '}
            <a href="mailto:info@pro-edu.eu" className="text-indigo-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            . Na reklamaci odpovíme bez zbytečného odkladu, nejpozději do 30 dnů.
          </p>
          <p>
            10.2. Spotřebitel má právo na mimosoudní řešení sporu u České obchodní inspekce (
            <a
              href="https://www.coi.cz"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-700 font-bold hover:underline"
            >
              www.coi.cz
            </a>
            ).
          </p>
          <p>10.3. Tato pravidla se řídí právním řádem České republiky.</p>
          <p>
            10.4. Tato pravidla nabývají účinnosti dnem 24. 11. 2026. U smlouvy uzavřené před změnou pravidel platí znění, které platilo při uzavření smlouvy, s výjimkou změn podle článku 6.
          </p>

          {/* Bottom Download & Cross-links Bar */}
          <div className="pt-4 mt-2 border-t border-gray-100 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-gray-500">
              <span>Účinné od 24. 11. 2026 | ProEdu, s.r.o.</span>
              <a
                href={DOCX_HREF}
                download={DOCX_DOWNLOAD_NAME}
                className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:text-indigo-900 hover:underline"
              >
                <Download size={14} />
                <span>Stáhnout dokument (.docx)</span>
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              <Link to="/terms" className="font-bold text-indigo-700 hover:underline">
                Obchodní podmínky &rarr;
              </Link>
              <Link to="/doprava-a-platba" className="font-bold text-indigo-700 hover:underline">
                Doprava a platba &rarr;
              </Link>
              <Link to="/privacy" className="font-bold text-indigo-700 hover:underline">
                Zásady ochrany osobních údajů &rarr;
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
