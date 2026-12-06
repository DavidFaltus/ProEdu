import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ShieldCheck,
  Scale,
  Download,
  FileText,
  CreditCard,
  RotateCcw,
  GraduationCap,
  Laptop,
  Lock,
} from 'lucide-react';
import { BookCyanIcon } from '../components/common/CustomIcon';
import { Button } from '../components/ui/button';

const DOCX_HREF = `${import.meta.env.BASE_URL}legal/vseobecne-obchodni-podminky-proedu.docx`;
const DOCX_FILENAME = 'Všeobecné obchodní podmínky ProEdu (kurzy a aplikace).docx';

const PROVIDER_ROWS = [
  { label: 'Obchodní firma', value: 'ProEdu, s.r.o.' },
  { label: 'IČO', value: '24466883' },
  { label: 'Sídlo', value: 'Uralská 689/7, Bubeneč, 160 00 Praha 6' },
  { label: 'Zápis v obchodním rejstříku', value: 'Městský soud v Praze, oddíl C, vložka 441629' },
  { label: 'E-mail', value: 'info@pro-edu.eu', href: 'mailto:info@pro-edu.eu' },
  { label: 'Web aplikace', value: 'pro-edu.eu', href: 'https://pro-edu.eu', external: true },
  { label: 'Plátce DPH', value: 'Ne' },
];

export default function Terms() {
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
          Platné a účinné od 24. 11. 2026
        </span>
      </div>

      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-10 border border-amber-200/60 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-100/50 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <BookCyanIcon size={22} />
              </div>
              <span className="text-xs font-black uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                Právní dokument
              </span>
            </div>

            <a
              href={DOCX_HREF}
              download={DOCX_FILENAME}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs sm:text-sm transition-colors shadow-xs"
            >
              <Download size={16} />
              <span>Stáhnout dokument (.docx)</span>
            </a>
          </div>

          <div>
            <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight">
              Všeobecné obchodní podmínky ProEdu, s. r. o.
            </h1>
            <p className="mt-2 text-sm text-gray-500 font-medium">
              Platné a účinné od 24. 11. 2026 | ProEdu, s.r.o.
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="space-y-6 text-sm leading-relaxed text-gray-700">
        {/* ================================================================ */}
        {/* ČÁST I – Společná ustanovení                                     */}
        {/* ================================================================ */}
        <div className="bg-[#FAF7F0] rounded-3xl p-5 sm:p-6 border border-amber-200/70 space-y-2">
          <div className="text-xs font-black uppercase tracking-wider text-amber-700">
            Část I
          </div>
          <h2 className="text-2xl font-bold text-gray-900">
            Část I – Společná ustanovení
          </h2>
          <p className="text-sm text-gray-700">
            Tato část se vztahuje na všechny služby poskytovatele, tedy na online doučování a vzdělávací kurzy (Část II) i na webovou aplikaci proeducator.eu včetně předplatného ProEdu Premium (Část III).
          </p>
        </div>

        {/* 1. Úvodní ustanovení */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <FileText size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>1. Úvodní ustanovení</span>
          </h3>
          <p>
            <strong>1.1.</strong> Tyto všeobecné obchodní podmínky (dále jen „OP“) upravují v souladu s ustanovením § 1751 odst. 1 zákona č. 89/2012 Sb., občanský zákoník (dále jen „občanský zákoník“), vzájemná práva a povinnosti vznikající mezi poskytovatelem a zákazníkem (spotřebitelem) při poskytování služeb online doučování, přípravy na zkoušky, vzdělávacích kurzů (dále jen „kurzy“) a při poskytování webové aplikace proeducator.eu a digitálního obsahu v ní (dále jen „aplikace“), včetně bezplatného režimu Free a placeného předplatného ProEdu Premium.
          </p>
          <p>
            <strong>1.2.</strong> Tyto OP jsou nedílnou součástí každé smlouvy o poskytování služeb uzavřené mezi poskytovatelem a zákazníkem. Zákazník, který využívá kurz i aplikaci, se řídí jedněmi OP; pro něj platí Část I a ty z částí II a III, které odpovídají službám, jež využívá.
          </p>
          <p>
            <strong>1.3.</strong> Při rozporu mají ustanovení Části II (kurzy) a Části III (aplikace) přednost před Částí I, a to pouze ve vztahu ke službě, které se týkají.
          </p>
          <p>
            <strong>1.4.</strong> Vymezení pojmů:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
            <li>
              <strong>Zákazník:</strong> spotřebitel, tedy fyzická osoba, která uzavírá smlouvu mimo rámec své podnikatelské činnosti. Je-li studentem osoba mladší 18 let, je zákazníkem její zákonný zástupce.
            </li>
            <li>
              <strong>Student:</strong> osoba, které je služba určena. Zákazník a student mohou být tatáž osoba.
            </li>
            <li>
              <strong>Uživatelský účet:</strong> jednotný účet zákazníka nebo studenta, prostřednictvím kterého je zajištěn přístup ke kurzům (záznamy, materiály) i k aplikaci.
            </li>
            <li>
              <strong>Digitální obsah:</strong> studijní materiály, testy, záznamy a funkce aplikace poskytované v digitální podobě.
            </li>
          </ul>
          <p>
            <strong>1.5.</strong> Poskytovatel zpřístupňuje OP v textové podobě, kterou lze uložit a vytisknout.
          </p>
        </section>

        {/* 2. Poskytovatel a kontakt */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-4">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Building2 size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>2. Poskytovatel a kontakt</span>
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-amber-200/60 bg-[#FAF7F0]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-amber-200/70 bg-amber-50/70">
                  <th className="py-3 px-4 font-bold text-gray-900 w-1/3">Údaj</th>
                  <th className="py-3 px-4 font-bold text-gray-900">Hodnota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-200/50">
                {PROVIDER_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className="py-3 px-4 font-semibold text-gray-600 align-top">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900 align-top">
                      {row.href ? (
                        <a
                          href={row.href}
                          {...(row.external
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                          className="text-amber-700 hover:underline"
                        >
                          {row.value}
                        </a>
                      ) : (
                        row.value
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Uzavření smlouvy a uživatelský účet */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900">
            3. Uzavření smlouvy a uživatelský účet
          </h3>
          <p>
            <strong>3.1. Objednávka:</strong> Zákazník objednává kurzy prostřednictvím webového formuláře nebo e-mailu, do aplikace se registruje nebo si předplatné Premium objednává přímo v aplikaci. Před odesláním objednávky poskytovatel zákazníkovi zobrazí hlavní vlastnosti služby, celkovou cenu, dobu trvání smlouvy a způsob jejího ukončení. Objednávka zavazující k platbě je označena tlačítkem s jednoznačným textem.
          </p>
          <p>
            <strong>3.2. Vznik smluvního vztahu:</strong> Smluvní vztah vzniká v okamžiku, kdy poskytovatel potvrdí přijetí objednávky na e-mailovou adresu zákazníka. U bezplatného režimu Free vzniká smluvní vztah dokončením registrace.
          </p>
          <p>
            <strong>3.3. Jednotný uživatelský účet:</strong> Pro kurzy i aplikaci používá zákazník jediný uživatelský účet. Přechod z kurzu do aplikace, nebo naopak, nevyžaduje uzavření nových obchodních podmínek, postačí objednání příslušné služby. Každá služba (kurz, Premium) představuje samostatnou smlouvu s vlastní cenou, dobou trvání a způsobem ukončení. Zrušením nebo skončením jedné služby není dotčena služba druhá.
          </p>
          <p>
            <strong>3.4. Povinnosti uživatele účtu:</strong> Zákazník je povinen uvádět pravdivé údaje, chránit své přihlašovací údaje a nesdělovat je třetím osobám. O podezření na zneužití účtu je povinen bez zbytečného odkladu informovat poskytovatele na adrese{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            .
          </p>
          <p>
            <strong>3.5. Účast nezletilých studentů:</strong> Je-li příjemcem služby (studentem) osoba mladší 18 let, objednávku vytvoří a smlouvu s poskytovatelem uzavírá její zákonný zástupce, který vystupuje jako zákazník a přebírá veškeré závazky vyplývající z těchto OP, zejména povinnost k úhradě ceny a dohled nad dodržováním pravidel výuky, autorských práv a podmínek užívání aplikace ze strany nezletilého studenta.
          </p>
          <p>
            <strong>3.6.</strong> Poskytovatel negarantuje dostupnost konkrétních časových termínů výuky. Termíny lekcí jsou sjednávány individuálně dle aktuálních kapacitních možností lektorů.
          </p>
          <p>
            <strong>3.7.</strong> Poskytovatel si vyhrazuje právo odmítnout objednávku či uzavření smlouvy bez udání důvodu, zejména v případě naplnění kapacit, nevhodnosti poptávané služby pro potřeby zákazníka nebo v případě předchozích neuhrazených závazků zákazníka.
          </p>
          <p>
            <strong>3.8.</strong> Komunikace mezi smluvními stranami probíhá zejména e-mailem na adresu uvedenou zákazníkem, resp. na adresu{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            . Zákazník je povinen oznámit změnu své e-mailové adresy.
          </p>
        </section>

        {/* 4. Cena a platební podmínky */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <CreditCard size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>4. Cena a platební podmínky</span>
          </h3>
          <p>
            <strong>4.1.</strong> Cena za služby a digitální obsah je stanovena dle aktuálního ceníku na webových stránkách. Ceny jsou konečné. Poskytovatel není plátcem DPH.
          </p>
          <p>
            <strong>4.2. Způsoby platby:</strong> Zákazník může platbu provést online platební kartou, Apple Pay nebo Google Pay prostřednictvím zabezpečené platební brány Comgate poskytované společností Comgate a.s. (licencovaná platební instituce pod dohledem ČNB,{' '}
            <a
              href="https://www.comgate.eu"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-700 underline font-semibold"
            >
              www.comgate.eu
            </a>
            ). Jiný způsob platby, například bankovním převodem na základě faktury, je možný pouze po předchozí dohodě s poskytovatelem.
          </p>
          <p>
            <strong>4.3. Okamžik zaplacení:</strong> Závazek zákazníka uhradit cenu je splněn okamžikem připsání částky na účet poskytovatele nebo potvrzením úspěšné autorizace platební bránou.
          </p>
          <p>
            <strong>4.4. Potvrzení o platbě:</strong> O každé úspěšné platbě je zákazník informován potvrzujícím e-mailem. Poskytovatel není plátcem DPH, proto nevystavuje daňové doklady, ale potvrzení o platbě nebo jiný doklad v souladu s platnými právními předpisy.
          </p>
          <p>
            <strong>4.5. Změna ceny:</strong> Zvýšení ceny se nevztahuje na již zaplacené plnění. U předplatného se postupuje podle článku 10.
          </p>
        </section>

        {/* 5. Autorská práva a ochrana obsahu */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <ShieldCheck size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>5. Autorská práva a ochrana obsahu</span>
          </h3>
          <p>
            <strong>5.1.</strong> Veškeré studijní materiály, nahrávky lekcí, testy, vysvětlení, studijní karty, postupy, software a vzhled aplikace poskytnuté v rámci kurzů či aplikace jsou autorským dílem poskytovatele nebo lektora a jsou chráněny právními předpisy.
          </p>
          <p>
            <strong>5.2.</strong> Zákazník je oprávněn využívat obsah výhradně pro svou osobní potřebu (nebo potřebu studenta, pro kterého službu objednal) a po dobu trvání příslušné smlouvy. Je přísně zakázáno obsah bez písemného souhlasu poskytovatele dále šířit, kopírovat, nahrávat, hromadně stahovat, prodávat či zpřístupňovat třetím osobám.
          </p>
          <p>
            <strong>5.3.</strong> Zakázáno je zejména automatizované stahování obsahu (tzv. scraping), obcházení technických ochran, sdílení přístupu k účtu a využívání obsahu k trénování systémů umělé inteligence.
          </p>
          <p>
            <strong>5.4.</strong> Závažné nebo opakované porušení tohoto článku zakládá právo poskytovatele omezit nebo zrušit přístup, odstoupit od smlouvy a požadovat náhradu prokázané škody.
          </p>
        </section>

        {/* 6. Odstoupení od smlouvy */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <RotateCcw size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>6. Odstoupení od smlouvy</span>
          </h3>
          <p>
            <strong>6.1.</strong> Zákazník jako spotřebitel má právo odstoupit od smlouvy do 14 dnů od jejího uzavření bez udání důvodu. Odstoupení lze oznámit e-mailem na adrese{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>{' '}
            nebo písemně na adresu sídla poskytovatele, například pomocí vzorového formuláře, který poskytovatel zašle na vyžádání. Lhůta je zachována, pokud je odstoupení odesláno před jejím uplynutím.
          </p>
          <p>
            <strong>6.2.</strong> Pokud zákazník požádá o zahájení výuky před uplynutím lhůty pro odstoupení, hradí při odstoupení poměrnou část ceny za již poskytnuté plnění. Byla-li služba na výslovnou žádost zákazníka a s jeho potvrzením o ztrátě práva na odstoupení plně poskytnuta, právo na odstoupení zaniká.
          </p>
          <p>
            <strong>6.3.</strong> Zákazník odesláním objednávky výslovně žádá a souhlasí se započetím poskytování digitálního obsahu ihned po dokončení platby před uplynutím zákonné lhůty pro odstoupení a bere na vědomí, že zpřístupněním obsahu ztrácí právo na odstoupení od smlouvy. Nebylo-li toto potvrzení uděleno, lze od smlouvy odstoupit do 14 dnů a zákazník hradí poměrnou část ceny za dobu, po kterou měl obsah zpřístupněn.
          </p>
          <p>
            <strong>6.4.</strong> Poskytovatel vrátí platbu nejpozději do 14 dnů od odstoupení, a to stejným způsobem, jakým ji přijal. Odstoupením od předplatného se opakované platby zastavují.
          </p>
          <p>
            <strong>6.5.</strong> Odstoupením od jedné smlouvy (například od kurzu) nejsou dotčeny ostatní smlouvy zákazníka (například Premium).
          </p>
        </section>

        {/* 7. Vady plnění, reklamace a mimosoudní řešení sporů */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Scale size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>7. Vady plnění, reklamace a mimosoudní řešení sporů</span>
          </h3>
          <p>
            <strong>7.1.</strong> Zákazník má při vadném plnění práva stanovená občanským zákoníkem a zákonem o ochraně spotřebitele. Tyto OP je nijak neomezují.
          </p>
          <p>
            <strong>7.2. Reklamace:</strong> Reklamaci (například neuskutečnění lekce vinou lektora, nefunkční digitální obsah či aplikace) uplatní zákazník na e-mail{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>{' '}
            s uvedením popisu vady a požadovaného způsobu řešení.
          </p>
          <p>
            <strong>7.3.</strong> Poskytovatel o reklamaci rozhodne a zákazníka o jejím vyřízení informuje bez zbytečného odkladu, nejpozději do 30 dnů od jejího uplatnění. Zákazník obdrží potvrzení o uplatnění a o vyřízení reklamace.
          </p>
          <p>
            <strong>7.4. Mimosoudní řešení sporů:</strong> V případě sporu má spotřebitel právo na mimosoudní řešení u České obchodní inspekce (
            <a
              href="https://www.coi.cz"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-700 font-bold hover:underline"
            >
              www.coi.cz
            </a>
            ).
          </p>
        </section>

        {/* ================================================================ */}
        {/* ČÁST II – Online doučování a kurzy                               */}
        {/* ================================================================ */}
        <div className="bg-[#FAF7F0] rounded-3xl p-5 sm:p-6 border border-amber-200/70 space-y-2">
          <div className="text-xs font-black uppercase tracking-wider text-amber-700">
            Část II
          </div>
          <h2 className="text-2xl font-bold text-gray-900">
            Část II – Online doučování a kurzy
          </h2>
          <p className="text-sm text-gray-700">
            Tato část se vztahuje pouze na objednané kurzy a online doučování.
          </p>
        </div>

        {/* 8. Online doučování a kurzy */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <GraduationCap size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>8. Online doučování a kurzy</span>
          </h3>
          <p>
            <strong>8.1. Povaha služby:</strong> Online doučování představuje vzdělávací podporu a konzultační činnost. Předmětem plnění je poskytnutí procesu výuky, nikoliv dosažení konkrétního výsledku.
          </p>
          <p>
            <strong>8.2.</strong> Poskytovatel neodpovídá za výsledky, které zákazník (nebo student) v souvislosti s užíváním služeb zaznamená. Poskytovatel negarantuje dosažení konkrétních studijních výsledků, zlepšení známek ani úspěch u přijímacích, maturitních či jiných zkoušek. Úspěch ve studiu závisí na řadě faktorů, které poskytovatel nemůže ovlivnit (např. domácí příprava studenta, jeho schopnosti či aktuální psychický stav u zkoušky). Tím nejsou dotčena zákonná práva zákazníka z vadného plnění.
          </p>
          <p>
            <strong>8.3. Bezplatná úvodní konzultace:</strong> Poskytovatel může nabízet novým zákazníkům bezplatnou úvodní online konzultaci (v délce trvání např. 15 minut). Účelem této konzultace je seznámení s formou výuky, zjištění potřeb zákazníka a technické prověření spojení. Na bezplatnou konzultaci vzniká nárok pouze jednou na jednoho zákazníka/studenta a poskytovatel si vyhrazuje právo ji odmítnout z kapacitních důvodů. V případě, že se zákazník na sjednanou konzultaci bez včasné omluvy nedostaví, nárok na náhradní bezplatný termín zaniká.
          </p>
          <p>
            <strong>8.4. Organizace výuky:</strong> Výuka probíhá ve skupinách v předem stanovených dnech a časech podle harmonogramu kurzu. Individuální doučování je sjednáváno dle aktuálních kapacitních možností lektorů.
          </p>
          <p>
            <strong>8.5. Technické požadavky:</strong> Zákazník je povinen zajistit si stabilní internetové připojení a funkční technické vybavení (mikrofon, kamera). Poskytovatel neodpovídá za výpadky výuky způsobené technickou chybou na straně zákazníka.
          </p>
          <p>
            <strong>8.6. Zrušení lekce lektorem:</strong> Pokud se lekce nemůže uskutečnit z důvodů na straně poskytovatele (např. náhlé onemocnění lektora) nebo v důsledku zásahu vyšší moci (tj. mimořádné, neovlivnitelné a nepředvídatelné události, jako jsou plošné výpadky internetové či elektrické sítě, rozsáhlé výpadky komunikačních platforem apod.), je poskytovatel povinen o tom zákazníka bez zbytečného odkladu informovat. Zákazníkovi bude v takovém případě nabídnut náhradní živý termín lekce, případně bude lekce kompenzována dodatečným záznamem či poměrným prodloužením kurzu. Není-li to možné, vrátí poskytovatel poměrnou část ceny za neuskutečněnou lekci. Smluvní strany neodpovídají za nesplnění povinností nebo prodlení způsobené vyšší mocí.
          </p>
          <p>
            <strong>8.7. Zrušení lekce zákazníkem:</strong> Vzhledem ke skupinovému charakteru výuky není možné termíny jednotlivých lekcí ze strany zákazníka měnit, posouvat ani individuálně nahrazovat. Poskytovatel si však vyhrazuje právo v odůvodněných případech (např. ze zdravotních důvodů) posoudit situaci zákazníka individuálně a dohodnout se na alternativním řešení; na takové individuální řešení však nevzniká právní nárok.
          </p>
          <p>
            <strong>8.8. Absence a kompenzace formou záznamu:</strong> Neúčast zákazníka (studenta) na jakékoliv lekci nezakládá nárok na vrácení ceny lekce ani na poskytnutí náhradního živého termínu. Jako standardní kompenzaci za neúčast poskytne poskytovatel zákazníkovi přístup k videozáznamu proběhlé lekce, a to po dobu 30 dnů od jejího konání.
          </p>
          <p>
            <strong>8.9. Pořizování a zpřístupnění záznamů:</strong> Zákazník bere na vědomí a souhlasí s tím, že průběh skupinových lekcí může být poskytovatelem nahráván za účelem vyhotovení záznamu pro účely studijní podpory a kompenzace absencí účastníků kurzu. Záznam primárně zachycuje výklad lektora a sdílenou obrazovku. Pokud si student nepřeje být na záznamu zachycen (obrazem či hlasem), je povinen mít po dobu konání lekce vypnutou kameru i mikrofon a dotazy pokládat výhradně prostřednictvím textového chatu. Podrobnosti o zpracování osobních údajů jsou uvedeny v{' '}
            <Link to="/privacy" className="text-amber-700 font-bold hover:underline">
              Zásadách ochrany osobních údajů
            </Link>
            .
          </p>
          <p>
            <strong>8.10.</strong> Zákazníkovi ani studentovi není dovoleno pořizovat vlastní audio či video nahrávky z lekcí bez předchozího písemného souhlasu poskytovatele. Zpřístupněný videozáznam od poskytovatele je určen výhradně pro osobní studijní potřebu studenta. Jeho stahování, další šíření, sdílení s třetími osobami nebo zveřejňování je přísně zakázáno a zakládá právo poskytovatele na odstoupení od smlouvy a náhradu škody.
          </p>
          <p>
            <strong>8.11.</strong> Lekce je určena výhradně pro registrovaného zákazníka (studenta). Účast dalších osob (např. kamarádů) na lekci bez předchozí domluvy a doplatku je považována za podstatné porušení smlouvy.
          </p>
          <p>
            <strong>8.12. Pravidla chování při výuce:</strong> Zákazník (student) je povinen se při výuce chovat v souladu s dobrými mravy a nenarušovat průběh lekce. V případě opakovaného nebo hrubého porušování pravidel výuky (např. nevhodné či vulgární chování vůči lektorovi nebo ostatním účastníkům) je poskytovatel oprávněn studenta po předchozí výstraze z lekce nebo celého kurzu vyloučit. Při vyloučení pro hrubé porušení nevzniká nárok na vrácení ceny za již poskytnuté lekce; cenu za lekce, které se neuskutečnily, poskytovatel vrátí poměrně.
          </p>
          <p>
            <strong>8.13. Přechod do aplikace:</strong> Student kurzu může svůj uživatelský účet využít i pro aplikaci (článek 9) bez nové registrace. Zrušením nebo skončením kurzu není dotčen přístup k aplikaci, a naopak.
          </p>
        </section>

        {/* ================================================================ */}
        {/* ČÁST III – Webová aplikace proeducator.eu                        */}
        {/* ================================================================ */}
        <div className="bg-[#FAF7F0] rounded-3xl p-5 sm:p-6 border border-amber-200/70 space-y-2">
          <div className="text-xs font-black uppercase tracking-wider text-amber-700">
            Část III
          </div>
          <h2 className="text-2xl font-bold text-gray-900">
            Část III – Webová aplikace proeducator.eu
          </h2>
          <p className="text-sm text-gray-700">
            Tato část se vztahuje na užívání aplikace v režimu Free i Premium.
          </p>
        </div>

        {/* 9. Webová aplikace proeducator.eu */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Laptop size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>9. Webová aplikace proeducator.eu</span>
          </h3>
          <p>
            <strong>9.1.</strong> Aplikace je online nástroj určený k procvičování a přípravě na zkoušky. V režimu Free je přístup k základním funkcím bezplatný. V režimu Premium získává zákazník přístup k rozšířenému obsahu podle článku 10.
          </p>
          <p>
            <strong>9.2. Technické požadavky:</strong> Pro užívání aplikace postačuje zařízení s aktuálním webovým prohlížečem a připojení k internetu. Poskytovatel negarantuje funkčnost aplikace na zastaralých prohlížečích a zařízeních.
          </p>
          <p>
            <strong>9.3. Dostupnost aplikace:</strong> Poskytovatel vynakládá úsilí o nepřetržitý provoz aplikace, nicméně jej negarantuje. Poskytovatel je oprávněn omezit provoz aplikace na nezbytně nutnou dobu z důvodu údržby, aktualizací nebo bezpečnosti a plánované odstávky se zavazuje oznámit předem. Pokud výpadek na straně poskytovatele významně omezí přístup k placenému obsahu, řeší se věc postupem podle článku 7, případně poměrným prodloužením předplatného.
          </p>
          <p>
            <strong>9.4. Změny aplikace:</strong> Poskytovatel si vyhrazuje právo aplikaci a obsah průběžně aktualizovat a vylepšovat. Změnu, která podstatně zhorší placené funkce, oznámí poskytovatel zákazníkovi předem a zákazník je oprávněn předplatné bez nákladů zrušit.
          </p>
          <p>
            <strong>9.5. Pravidla užívání:</strong> Uživatel je povinen aplikaci užívat v souladu s dobrými mravy a těmito OP. Je zakázáno zejména obcházet technické ochrany, narušovat provoz aplikace, vkládat škodlivý či protiprávní obsah, sdílet přístup k účtu a automatizovaně stahovat obsah. V případě závažného nebo opakovaného porušování je poskytovatel oprávněn omezit přístup nebo zrušit uživatelský účet, u předplatného Premium po předchozí výstraze.
          </p>
          <p>
            <strong>9.6. Studijní data:</strong> Výsledky procvičování, statistiky a studijní karty jsou ukládány k uživatelskému účtu a slouží k analytice a doporučení dalšího učení. Podrobnosti o zpracování osobních údajů jsou uvedeny v{' '}
            <Link to="/privacy" className="text-amber-700 font-bold hover:underline">
              Zásadách ochrany osobních údajů
            </Link>
            .
          </p>
          <p>
            <strong>9.7.</strong> Aplikace je studijní pomůcka. Poskytovatel negarantuje, že její užívání povede ke zlepšení výsledků ani k úspěchu u zkoušek. Tím nejsou dotčena zákonná práva zákazníka z vadného plnění.
          </p>
          <p>
            <strong>9.8. Zrušení uživatelského účtu:</strong> Uživatel je oprávněn účet kdykoli zrušit e-mailem na adrese{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            . Zrušením účtu se ukončuje i případné předplatné; již zaplacené nevyužité období se nevrací, nejde-li o případy uvedené v{' '}
            <Link to="/pravidla-opakovanych-plateb" className="text-amber-700 font-bold hover:underline">
              Pravidlech opakovaných plateb
            </Link>
            . S údaji se po zrušení účtu nakládá podle{' '}
            <Link to="/privacy" className="text-amber-700 font-bold hover:underline">
              Zásad ochrany osobních údajů
            </Link>
            .
          </p>
        </section>

        {/* 10. Digitální předplatné ProEdu Premium */}
        <section
          id="predplatne"
          className="scroll-mt-24 bg-white rounded-3xl p-6 sm:p-8 border border-amber-200/80 shadow-xs space-y-4"
        >
          <div className="flex items-start gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-black text-sm shrink-0 mt-0.5">
              ★
            </span>
            <h3 className="text-xl font-bold text-gray-900">
              10. Digitální předplatné ProEdu Premium
            </h3>
          </div>
          <p>
            <strong>10.1. Charakteristika služby:</strong> Služba ProEdu Premium představuje časově omezený přístup k prémiovému digitálnímu obsahu (neomezené procvičování testů na přijímací zkoušky na SŠ, podrobná vysvětlení krok za krokem, studijní materiály a analytika).
          </p>
          <p>
            <strong>10.2. Cena a opakované platby:</strong> Cena předplatného ProEdu Premium činí 99 Kč včetně všech daní a poplatků za každých 30 kalendářních dnů. Předplatné se automaticky obnovuje, dokud jej zákazník nezruší. Podrobnosti o opakovaných platbách, neúspěšných platbách, změně ceny a vrácení peněz upravují{' '}
            <Link to="/pravidla-opakovanych-plateb" className="text-amber-700 font-bold hover:underline">
              Pravidla opakovaných plateb (předplatné ProEdu Premium)
            </Link>
            .
          </p>
          <p>
            <strong>10.3. Souhlasy zákazníka:</strong> Před první (iniciační) platbou zákazník samostatnými, předem nezaškrtnutými poli:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-700">
            <li>
              výslovně uděluje souhlas s uložením údajů o platební kartě na straně zabezpečené platební brány Comgate a s automatickým strháváním 99 Kč každých 30 dnů do zrušení předplatného,
            </li>
            <li>
              výslovně žádá o okamžité zpřístupnění digitálního obsahu ihned po dokončení platby a bere na vědomí, že jeho zpřístupněním ztrácí právo odstoupit od smlouvy ve lhůtě 14 dnů.
            </li>
          </ul>
          <p>
            <strong>10.4. Zrušení předplatného zákazníkem:</strong> Zákazník je oprávněn předplatné kdykoliv a bez udání důvodu zrušit, a to v aplikaci v sekci Nastavení → Předplatné tlačítkem „Zrušit předplatné“, případně zasláním e-mailu na adresu{' '}
            <a href="mailto:info@pro-edu.eu" className="text-amber-700 font-bold hover:underline">
              info@pro-edu.eu
            </a>
            . Po zrušení zůstává prémiový přístup aktivní až do konce již uhrazeného 30denního období. Po jeho skončení se účet automaticky přepne na bezplatný režim (Free) a žádné další poplatky se již nestrhnou. Poskytovatel neúčtuje žádné storno poplatky.
          </p>
          <p>
            <strong>10.5. Informování zákazníka:</strong> O každém úspěšném i neúspěšném stržení částky je zákazník informován potvrzujícím e-mailem. Před každým dalším stržením poskytovatel zasílá zákazníkovi předem připomenutí.
          </p>
          <p>
            <strong>10.6.</strong> Student kurzu může předplatné Premium využívat bez nové registrace. Cena a doba trvání předplatného jsou nezávislé na kurzu.
          </p>
        </section>

        {/* ================================================================ */}
        {/* ČÁST IV – Osobní údaje a závěrečná ustanovení                    */}
        {/* ================================================================ */}
        <div className="bg-[#FAF7F0] rounded-3xl p-5 sm:p-6 border border-amber-200/70 space-y-2">
          <div className="text-xs font-black uppercase tracking-wider text-amber-700">
            Část IV
          </div>
          <h2 className="text-2xl font-bold text-gray-900">
            Část IV – Osobní údaje a závěrečná ustanovení
          </h2>
        </div>

        {/* 11. Ochrana osobních údajů a závěrečná ustanovení */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/70 shadow-xs space-y-3">
          <h3 className="text-xl font-bold text-gray-900 flex items-start gap-2.5">
            <Lock size={20} className="text-amber-600 shrink-0 mt-1" />
            <span>11. Ochrana osobních údajů a závěrečná ustanovení</span>
          </h3>
          <p>
            <strong>11.1.</strong> Ochrana osobních údajů probíhá v souladu s nařízením GDPR. Podrobné informace pro kurzy i aplikaci jsou uvedeny v samostatném dokumentu{' '}
            <Link to="/privacy" className="text-amber-700 font-bold hover:underline">
              Zásady ochrany osobních údajů
            </Link>{' '}
            na webu poskytovatele.
          </p>
          <p>
            <strong>11.2.</strong> Poskytovatel si vyhrazuje právo na změnu OP. Pro zákazníka je rozhodné znění účinné v okamžiku uzavření smlouvy. U smluv uzavřených na dobu neurčitou, zejména u předplatného a uživatelského účtu v aplikaci, poskytovatel oznámí změnu nejméně 30 dnů předem a zákazník je oprávněn smlouvu před účinností změny bez nákladů ukončit.
          </p>
          <p>
            <strong>11.3.</strong> Smluvní vztahy založené těmito OP se řídí právním řádem České republiky. Je-li některé ustanovení těchto OP neplatné nebo nevymahatelné, nemá to vliv na platnost ostatních ustanovení.
          </p>
          <p>
            <strong>11.4.</strong> Tyto OP nahrazují dřívější obchodní podmínky poskytovatele pro kurzy i aplikaci a jsou platné a účinné od 24. 11. 2026.
          </p>

          {/* Footer / Cross-links & Download */}
          <div className="pt-4 mt-4 border-t border-gray-100 space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-gray-500 gap-2">
              <span>Platné a účinné od 24. 11. 2026 | ProEdu, s.r.o.</span>
              <a
                href={DOCX_HREF}
                download={DOCX_FILENAME}
                className="inline-flex items-center gap-1.5 font-bold text-amber-700 hover:underline"
              >
                <Download size={14} />
                <span>Stáhnout dokument (.docx)</span>
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <Link to="/privacy" className="font-bold text-amber-700 hover:underline">
                Zásady ochrany osobních údajů &rarr;
              </Link>
              <Link to="/pravidla-opakovanych-plateb" className="font-bold text-amber-700 hover:underline">
                Pravidla opakovaných plateb &rarr;
              </Link>
              <Link to="/doprava-a-platba" className="font-bold text-amber-700 hover:underline">
                Doprava a platba &rarr;
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
