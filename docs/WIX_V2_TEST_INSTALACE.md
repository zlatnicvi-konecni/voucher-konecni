# Wix Studio a Vouchery V2 — instalace a přejímka na kopii

Tento postup navazuje na Draft PR #3 a issue #4. Tok vede z nativní stránky přes běžnou pokladnu Wix Stores do **stejného finančního JOURNALU V2**, který používá Android v testovací instanci. Starší B1 zkouška se SQLite a připravovaným Apps Scriptem zůstává historickou dokumentací. Pro tento postup se zakládá jedna izolovaná instance V2 s hlavním sešitem a jeho nezávislým JOURNALEM podle návodu backendu. Samostatný registr pro Wix nevzniká.

Nové poukazy platí **365 × 24 hodin od emise**. PDF uvádí datum uložené expirace v pásmu Europe/Prague. Původní záznamy se nepřepočítávají. Wix v této etapě přijímá pouze ručně potvrzené offline platby z kopie. Uplatnění probíhá v testovacím Androidu. Políčka pro obdarovaného, zprávu a termín zůstávají na stránce a validují se. Testovací pokladna jejich hodnoty nepřenáší a přílohy posílá výhradně ověřenému majiteli.

## 1. Založte kopii

1. V **dashboardu ostrého webu** otevřete **Home → Site Actions (…) → Duplicate Site** a pojmenujte kopii `Koneční – TEST VOUCHERY`. Dále pracujte v dashboardu kopie a poznamenejte si ID za `/dashboard/` a její testovací adresu. Nepoužívejte **Deploy Test Site** na původním webu. Doména, tarif, platební brána a původní Wix Gift Cards zůstávají na původním webu. [Duplikace webu](https://support.wix.com/en/article/duplicating-your-site-1472847)
2. Na kopii vypněte indexování v **SEO Settings**, omezte přístup na interní testery podle možností Wixu a viditelně označte web jako **TEST – NEPLATNÉ POUKAZY**. Zkontrolujte objednávky, automatizace a příjemce Wix e-mailů na kopii. Pro test používejte fiktivní údaje a vlastní e-mail, aby ani standardní systémové e-maily Wixu neodešly skutečným zákazníkům. Původní katalog ponechte pro vzhled. Odeberte možnost objednat šperky na kopii podle dostupných nastavení a otestujte přímé odkazy do košíku.
3. V **Store Products → Products → New Product → Digital file** na kopii vytvořte tři samostatné produkty `TEST Poukaz 3000`, `TEST Poukaz 5000` a `TEST Poukaz 10000`. Nastavte ceny 3 000, 5 000 a 10 000 CZK bez slev a poplatků. Pokud Wix vyžaduje soubor, nahrajte krátký interní dokument s nápisem **TEST – NEPLATNÉ** bez kódu. Wix může tento soubor poslat automaticky. Originální předlohy ani vystavené PDF do katalogu nepatří. Produkty udržte koupitelné a vylučte je z galerie šperků výběrem kategorie.
4. Zapište si ID produktů z adres jejich detailu na dashboardu kopie. Použijte [Get Catalog Version](https://dev.wix.com/docs/api-reference/business-solutions/stores/catalog-versioning/get-catalog-version) pro ID kopie. Pro Catalog V1 bez voleb zapište ke každému produktu `DEFAULT`. U [Catalog V3](https://dev.wix.com/docs/api-reference/business-solutions/stores/catalog-v3/e-commerce-integration) načtěte přes **Get Product** varianty produktu a zapište ID jediné výchozí varianty s prázdným seznamem `choices`. Pokud používáte REST API klíč k inventarizaci, omezte jej na čtení katalogu této kopie. Integrace jej nepotřebuje.
5. V dashboardu **Accept Payments → Manual Payments → Connect** nastavte jediné povolené platební chování. Napište „TEST – peníze neposílejte“ a neuvádějte bankovní účet. Wix obvykle vyžaduje pro tuto funkci tarif s podporou plateb i při offline platbě. Pokud kopie checkout blokuje, podmínkou plné přejímky je samostatný schválený tarif pro kopii. Zastavte se před nákupem tarifu a nepřevádějte tarif z ostrého webu. [Digitální produkty](https://support.wix.com/en/article/wix-stores-adding-a-digital-product) · [Ruční platby a tarif](https://support.wix.com/en/article/setting-up-manual-offline-payments)

## 2. Připravte Apps Script a Android

1. V soukromém checkoutu backendu použijte commit `7e399e271a0b1a92ab20d0733669b614e18c3a64`. Založte vyhrazený TEST projekt a jeho dva sešity podle [TEST_SETUP.md](https://github.com/zlatnicvi-konecni/voucher/blob/develop/voucher-production-install/docs/TEST_SETUP.md). Android TEST musí mít stejnou adresu `/exec` a stejné `instanceId`. Správně připravené `GET /exec` vrátí `environment: "TEST"`, `financialWrites: true` a očekávané ID. Používejte jen vlastní TEST Android a testovací kódy. Pro kontrolu českých přehledů použijte postup [AKTUALIZACE_PILOTU.md](https://github.com/zlatnicvi-konecni/voucher/blob/develop/voucher-production-install/docs/AKTUALIZACE_PILOTU.md). Pro zálohy ověřte zálohování **obou** testovacích sešitů podle [ZALOHY_A_OBNOVA_QA.md](https://github.com/zlatnicvi-konecni/voucher/blob/develop/voucher-production-install/docs/ZALOHY_A_OBNOVA_QA.md).
2. Stáhněte soukromou větev [feature/wix-voucher-v2-test-adapter](https://github.com/zlatnicvi-konecni/voucher/tree/feature/wix-voucher-v2-test-adapter), která vychází z uvedeného commitu a obsahuje nový adaptér i regresní testy. K tomuto předání patří revize `7a8c1c6d7a077e741e0f636c4c8d6f9d35eef5fb`.

   ```sh
   git fetch origin feature/wix-voucher-v2-test-adapter
   git switch --detach FETCH_HEAD
   node --test qa/backend-model.test.cjs qa/backup-restore.test.cjs qa/production-install.test.cjs
   ```

   V Apps Script editoru **testovacího projektu** aktualizujte `Code.gs` a `PilotViews.gs` a přidejte skript `WixVoucher.gs` z této větve. Pro test e-mailu v **Project Settings** povolte zobrazení manifestu a v `appsscript.json` přidejte rozsah `https://www.googleapis.com/auth/script.send_mail` do existujícího `oauthScopes` v editoru testovacího projektu. Zachovejte rozšířenou službu Drive API v3.
3. V **Deploy → Manage deployments** upravte existující **TEST** Web app na **New version** se stejnou adresou `/exec`, aby ji sdílel i Android. Aplikace běží jménem majitele a přijímá přístup z Wix backendu podle návodu TEST. URL na `/dev` sem nepatří. Pokud teprve vytváříte nasazení, zřiďte pro tento TEST projekt jen jedno. Znovu ověřte odpověď `GET` i Android lookup známého TEST poukazu.
4. V **Project Settings → Script properties** přidejte hodnoty podle tabulky. Vytvořte samostatný náhodný klíč například příkazem `openssl rand -hex 32` na vlastním počítači. Jeho 64 znaků se používá jako text v obou systémech.

   | Vlastnost Apps Scriptu | Hodnota |
   | --- | --- |
   | `V2_WIX_TEST_ENABLED` | `0` do dokončení kontroly, pak `1` |
   | `V2_WIX_TEST_SITE` | ID duplikované Wix stránky |
   | `V2_WIX_TEST_INSTANCE` | Hodnota `instanceId` z TEST `GET /exec` |
   | `V2_WIX_TEST_EXEC` | Přesná adresa tohoto TEST nasazení `/exec` |
   | `V2_WIX_TEST_KEY` | Nový samostatný 64znakový klíč |
   | `V2_WIX_TEST_CATALOG` | JSON pole `catalog` z konfigurace Wix, bez zbytku objektu |
   | `V2_WIX_TEST_MAIL_TO` | E-mail vlastníka hlavního sešitu TEST, malými písmeny |
   | `V2_WIX_TEST_PDF_FOLDER` | ID samostatné soukromé složky v My Drive vlastněné stejným účtem |

   Klíč patří pouze do Script properties a Wix Secrets kopie. Ponechte hodnoty `V2_MASTER`, Android klíče, obnovovací klíče a pravidla přístupu k JOURNALU podle backendu. Pokud se obnoví záloha do jiného projektu nebo se změní adresa nasazení, znovu ověřte režim a identitu před zapnutím adaptéru.

## 3. Vložte Velo soubory do Wix Studia

1. Otevřete **Edit Site** jen pro kopii a zapněte kód v **Code → Start Coding**. Použijte existující návrh PR #3 s prvky a ID v [WIX_B0_HANDOFF.md](WIX_B0_HANDOFF.md). Zachovejte originální fotografii, ořez, rozložení, vzhled i všechna pole. V textu o platnosti uveďte „Nově vydané dárkové poukazy platí 365 dní od vydání.“ CTA **Koupit** napojte jen na Velo kód. Pokud je produkční formulář na kopii stále uzavřený ve Wix Gift Cards widgetu, využijte nativní formulář B0 na kopii a tento widget odpojte pouze na kopii. Společné ostré prvky ani původní stránku nemažte.
2. Podle tabulky vložte kód. Pokud backend `events.js` už existuje, přidejte import a volání do existujícího handleru stejné události. Mějte jediný export `wixEcom_onOrderPaymentStatusUpdated`. Zkontrolujte ostatní handlery kopie, aby pro pokus nevyrobily další voucher nebo neposílaly produkční e-mail.

   | Soubor z PR | Místo ve Wix Studio |
   | --- | --- |
   | `wix/public/voucher-model.js` | **Public & Backend → Public → voucher-model.js** |
   | `wix/backend/voucher-domain.js`, `voucher-protocol.js`, `voucherPaidOrder.js`, `voucherTest.js` | **Public & Backend → Backend**, každý jako samostatný soubor .js |
   | `wix/backend/voucherCheckout.web.js` | **Backend → New Web Module → voucherCheckout.web.js** |
   | `wix/backend/events.js` | **Backend → events.js** |
   | `wix/pages/darkovy-poukaz.js` | **Page Code** stránky `/darkovy-poukaz` na kopii |
   | `wix/dashboard/voucher-test.js` | **Pages → Add New Page → Dashboard Page**, kód interní stránky „TEST Vouchery“ |

   Na interní stránku vložte textový vstup `testOrderId`, tlačítko `retryVoucherOrder` a text výsledku `testOrderStatus`. Oprávnění k opakování má pouze správce. Při prvním testu události tento nástroj použijte až po kontrole logu, abyste prokázali, že se emise spustila automaticky. [Dashboard Page](https://dev.wix.com/docs/develop-websites/articles/coding-with-velo/frontend-code/dashboard-admin-pages/add-a-dashboard-page)
3. V dashboardu kopie otevřete **Secrets Manager → Add New Secret** a vytvořte `VOUCHER_V2_TEST`. Použijte obsah [wix-secret.example.json](../integration/voucher-v2/wix-secret.example.json). Dosadíte ID, nasazení, klíč a produkty podle výše uvedených kroků. Hodnotou `notBefore` zvolíte začátek nové zkoušky v ISO 8601, například `2026-11-27T12:00:00+01:00` pro odpovídající den a čas. Tak se starší objednávky kopie nedostanou do emise. Ponechte `enabled: false` při prvním ověření zavřeného checkoutu. Pak po kontrole ID a katalogu zapněte Wix konfiguraci a `V2_WIX_TEST_ENABLED` v Apps Scriptu.
4. Publikujte **výhradně samostatnou kopii** s testovací adresou, pokud ji majitel používá pro přejímku. Preview ověří vzhled a ovládání. Platební událost vyžaduje zveřejněnou kopii. [Velo platební událost](https://dev.wix.com/docs/velo/events-service-plugins/e-commerce/events/on-order-payment-status-updated)

## 4. Ověřte nákup, JOURNAL, PDF a e-mail

1. Z testovací adresy přejděte přes **Koupit** do standardní pokladny. Zvolte offline platbu a vytvořte objednávku bez převodu. V Apps Scriptu a Androidu ověřte, že objednávka před označením `PAID` nevydala žádný poukaz. Na dashboardu kopie v **Orders** ji ručně označte jako zaplacenou. Použijte interní ID z adresy detailu objednávky, nikoli její pořadové číslo.
2. Počkejte na zpracování události a ověřte počet potvrzených operací v JOURNALU. Když Velo zaznamená `WIX_TEST_VOUCHER_REVIEW`, ověřte v testu přes [Get Order](https://dev.wix.com/docs/velo/apis/wix-ecom-backend/orders/get-order) a [List Transactions For Single Order](https://dev.wix.com/docs/velo/apis/wix-ecom-backend/order-transactions/list-transactions-for-single-order) schválenou objednávku, měnu, položky, součty a jednu schválenou offline transakci bez refundace. Některé postupy ve Wixu vykážou `PAID` bez transakce. Takový výsledek je blokér přejímky a nesmí se obcházet ručním zápisem. Při časovém limitu síťového volání použijte interní stránku **TEST Vouchery** a zadejte stejné ID. Velo znovu načte objednávku a potvrzeným jednotkám vrátí stejné kódy.
3. V Apps Script editoru projektu vázaného na hlavní sešit TEST spusťte jako vlastník `adminExportWixTestOrderV2`. Dialog v sešitu přijme interní ID. Po kontrole počtu zkopírujte vrácené JSON do soukromého `export.json` mimo checkout Git. PDF vykreslete z původních tří soukromých předloh podle [tools/pdf/README.md](../tools/pdf/README.md). Kalibraci vytvořte příkazem z návodu PDF s koncovým přepínačem `--wix`. Vytiskněte ji v měřítku 100 % a schvalte rozložení pro všechny používané nominály. Do soukromého `schvaleni.json` uložte pro každý schválený nominál klíče `sha256`, `visualApproved` a `printApproved` podle `original-templates.mjs`. Oba souhlasy musí být true pouze u ověřeného výtisku.

   ```sh
   npm ci --prefix tools/pdf
   mkdir -m 700 /soukrome/pdf
   node tools/pdf/render-wix-order.mjs /soukrome/export.json /soukrome/originaly /soukrome/pdf /soukrome/schvaleni.json
   ```

   Originály se načítají podle kontrolního součtu a upravuje se pouze výsledná kopie. Výstup obsahuje shodný QR a textový kód z JOURNALU, datum jeho platnosti a označení `TEST / NEPLATNÝ POUKAZ`.
4. Nahrajte výsledné PDF do nastavené složky Drive bez sdílení. V Apps Scriptu spusťte jako majitel `adminSendWixTestOrderV2` a potvrďte rozsahy pro Drive a MailApp. Do dialogu zadejte interní ID objednávky, jednu mezeru a počet zaplacených kusů. Funkce odešle jeden e-mail s přílohami pro tuto objednávku na schválený e-mail vlastníka sešitu. Ověřte skutečnou doručenou zprávu včetně všech PDF, poté spusťte stejnou akci znovu a ověřte, že nepřijde další zpráva. Při nejasném výsledku po zahájení odeslání nejprve prověřte schránku a historii Apps Scriptu. Příznak nejistého odeslání brání slepému opakování. Skutečné doručení je splněno až kontrolou schránky.
5. Ověřte v TEST Androidu shodu textu s naskenovaným QR a dohledání zůstatku. Proveďte částečné a úplné čerpání. V sešitu ověřte obsluhu **Wix TEST** u vydání a Android obsluhu u čerpání. Vyzkoušejte všechny tři nominály, množství 2, dvojí opakování téže objednávky, souběžné opakování, ztracenou odpověď, změnu ceny, slevu, nesprávnou měnu, storno před emisí a refundaci. Refundaci po emisi řešte ručně při zastaveném dalším zpracování dané objednávky. V této etapě se poukaz automaticky nerefunduje ani neruší.
6. V protokolu pro PR zaznamenejte výsledky bez jmen, adres, klíčů a poukazových kódů. Majitel a nezávislý tester zkontrolují desktop i mobil, pokladnu, JOURNAL, skutečný e-mail a TEST Android. Tímto postupem se nemění platnost historických poukazů, produkční review hold ani původní způsob prodeje.

## Vypnutí kopie

V Apps Scriptu nastavte `V2_WIX_TEST_ENABLED=0` a v Secrets kopie `enabled: false`. Podle potřeby stáhněte publikaci pouze testovací kopie. Vydané TEST poukazy a kontrolní záznamy zůstávají v jejich JOURNALU. Při výměně Wix klíče aktualizujte obě strany. Případné přepnutí ostrého webu má vlastní schvalování, nasazení a přejímku.

## Místní kontrola před instalací

Z kořene Wix repozitáře spusťte:

```sh
node --test tests/wix-b0.test.mjs tests/wix-integration.test.mjs tests/wix-v2-order.test.mjs
npm test --prefix tools/pdf
```

Testy objednávek používají syntetické vstupy podle kontraktu Wixu. Testy
soukromých předloh vyžadují lokální originály a proměnné prostředí uvedené
v [návodu PDF](../tools/pdf/README.md). Skutečný checkout, Apps Script `/exec`,
příjem e-mailu, fyzický tisk a Android na zařízení se přejímají v kroku 4.
