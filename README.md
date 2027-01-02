# Vena: czat z panelem admina

- `/` – czat: odwiedzający zadają pytania
- `/admin` – panel: logujesz się kodem i odpowiadasz

## Lokalnie
Raz `npm install`, a potem `ADMIN_CODE=twoj-kod npm run dev` i http://localhost:3000. Żeby działała też AI, dodaj przed komendą `ANTHROPIC_API_KEY=...`. Dane są tylko w pamięci i znikają po restarcie.

## Vercel
1. Na vercel.com wybierz Add New → Project i zaimportuj to repozytorium. Framework: Other, bez komendy build.
2. W Storage podłącz do projektu bazę **Upstash Redis**. Może to być ta sama baza, której używa inny projekt: wszystkie nazwy zaczynają się tu od `verse:` (to poprzednia nazwa strony; nie zmieniaj jej, bo znikną zapisane rozmowy). Zmienne `KV_REST_API_URL` i `KV_REST_API_TOKEN` powinny dodać się same.
3. W Settings → Environment Variables dodaj `ADMIN_CODE` ze swoim kodem. Najlepiej dłuższym niż 4 cyfry. Kodu nie ma w plikach i nie wpisuj go tam.
4. Tam samo dodaj `ANTHROPIC_API_KEY`: klucz z [Claude Console](https://platform.claude.com/settings/keys). Bez niego działa wszystko oprócz Artificial intelligence. Klucza też nie wpisuj do plików.
5. Zrób Redeploy, żeby zmienne zaczęły działać.

## Actual i Artificial intelligence
Pod polem pisania użytkownik wybiera, kto odpowiada w danej rozmowie:
- **Actual intelligence**: piszesz w panelu, jak dotąd.
- **Artificial intelligence**: odpowiada Claude Haiku. Umie to samo co panel: tabele, wykresy, pytania, propozycje, tekst do skopiowania, źródła, tok myślenia i formatowanie. Widzi też obrazy i potrafi szukać w internecie.

Artificial intelligence ma też czerwony pisak:
- **Rysunki**: gdy ktoś poprosi o obraz, zdjęcie albo rysunek, AI rysuje go kreskami na oczach użytkownika. Proste schematy i mapki może dorysować sama, gdy pomagają coś wyjaśnić. Scenę układa sama AI, a kontury zwierząt, ludzi i przedmiotów bierze z otwartego zbioru [OpenMoji](https://openmoji.org) (licencja CC BY-SA 4.0). Kontury są zmienione: zapisane jako same linie, bez wypełnień i kolorów. Licencja wymaga podania autorów; na stronie tego nie ma, więc ten wpis musi tu zostać. Rysunek można zapisać jako obraz. Kod: `lib/draw.js`, dane: `lib/openmoji.json`, rysowanie na stronie: `public/drawing.js`.
- **Znaki w tekście**: np. znak zapytania przy czymś niepewnym, ptaszek, kółko wokół słowa, podkreślenie. Lista znaków: `public/signs.js`. Możesz ich używać też w swoich odpowiedziach: `{?}`, `{!}`, `{ok}`, `{nie}`, `{strzałka}`, `{żarówka}`, `{gwiazdka}`, `{serce}`, `{uśmiech}`, `{smutek}`, `{słońce}`, `((kółko))`, `__podkreślenie__`.

Gdy w Actual intelligence przez 3 minuty nie ma odpowiedzi, pod kropkami pojawia się propozycja przełączenia na Artificial intelligence. Strona nigdy nie przełącza sama. Czas: `SUGGEST_AI_AFTER` w `public/config.js`.

Strona pamięta wybór, a podpisy pod odpowiedziami pokazują, który tryb odpowiedział. W rozmowie z AI też możesz pisać z panelu. Takie rozmowy nie trafiają do „Czekają”, chyba że AI nie odpowie przez minutę. Gdy AI nie działa (brak klucza, brak środków, limit), powód widać w panelu nad listą rozmów.

Co gdzie zmienić:
- Kim jest AI, jak pisze i kiedy używa dodatków: `lib/instructions.js`, zwykłym językiem
- Model, limity i wyszukiwanie: początek `lib/ai.js`. Domyślnie najwyżej 300 odpowiedzi (razem ze szkicami z panelu) i ok. 40 wyszukiwań dziennie na całej stronie oraz 60 odpowiedzi na godzinę dla jednej osoby. `SEARCHES_PER_DAY = 0` wyłącza wyszukiwanie.
- Od którego trybu zaczyna nowa osoba: `START_WITH_AI` w `public/config.js`

Wiadomości i obrazy z rozmów w trybie Artificial intelligence są wysyłane do Anthropic. Tak samo rozmowa, w której klikniesz „Podpowiedź AI”.

## Pomoc w panelu
- **Podpowiedź AI** nad polem pisania: AI pisze szkic odpowiedzi, a Ty go poprawiasz i wysyłasz. Nic nie wysyła się samo. Jeśli coś już jest w polu, AI bierze to za wskazówkę. „Inny szkic” pisze od nowa, „Cofnij szkic” oddaje to, co było w polu.
- **Statystyki** (ikona wykresu na górze): rozmowy, odpowiedzi AI i Twoje, koszt AI oraz lista odpowiedzi z kciukiem w dół z ostatnich 7, 30 albo 90 dni. Kliknięcie w odpowiedź otwiera rozmowę. Koszt jest liczony z cennika Anthropic wpisanego w `lib/ai.js` (`PRICE`), więc dokładna kwota jest zawsze w Claude Console. Usunięte rozmowy zostają w liczbach, ale bez treści.

## Co potrafi czat
- Przycisk „+”: zdjęcie, aparat (na telefonie) i rysunek odręczny. Obrazy można też wkleić albo upuścić na stronę. W panelu tak samo.
- Mikrofon: dyktowanie po polsku. Mowę zamienia na tekst przeglądarka (Chrome wysyła nagranie do Google, Safari korzysta z Siri), a serwer strony dostaje tylko tekst. W przeglądarkach bez tej funkcji, np. w Firefoksie, przycisku nie ma.
- Pod odpowiedzią: kopiowanie, ocena, czytanie na głos i prośba o inną odpowiedź. Oceny i prośby widać w panelu.
- Dopóki nikt nie odpisał, pytanie można cofnąć do pola i poprawić (ołówek albo kwadrat). Gdy odpowiedź się pisze, kwadrat pokazuje ją od razu w całości.
- Menu „…” przy rozmowie: przypnij, zmień nazwę, pobierz lub udostępnij, usuń. Przypięcia i nazwy są zapamiętane tylko w przeglądarce tej osoby.
- W panelu przycisk „Aa” rozwija do góry trzy grupy:
  - Tekst: pogrubienie, kursywa, skreślenie, zakreślenie, kod, nagłówek, listy, cytat i zadania do odhaczenia. Efekt widać od razu w polu. Skróty: Ctrl+B i Ctrl+I.
  - Wstaw: pytania, tabela (można wkleić z Excela), wykres słupkowy lub liniowy, propozycje kolejnych wiadomości, tekst do skopiowania, źródła i tok myślenia. Najwyżej 6 w jednej odpowiedzi.
  - Pytania (od 1 do 5) pojawiają się użytkownikowi zamiast pola pisania, po jednym naraz. W każdym zaznacza jedną albo kilka odpowiedzi, może też wpisać własną, pominąć pytanie, wrócić do poprzedniego albo zamknąć całość. Kod: `public/questions.js`.
  - Co teraz widzi użytkownik: np. „Szukam w internecie” zamiast zmieniających się słów. Znika po 2 minutach albo gdy admin zacznie pisać. Lista: `DOING` w `public/config.js`.
- Gdy karta jest w tle, a ktoś czeka na odpowiedź, strona sprawdza ją co 20 sekund (najdłużej 10 minut) i zmienia tytuł karty.

## Games
Zakładka w lewym menu: kółko i krzyżyk, wisielec, cztery w rzędzie, kropki i kreski, statki i „Co rysuję?”. Gracz pisze czarnym pisakiem, Vena czerwonym.
- Ruchy Veny liczy przeglądarka (`public/games/brain.js`), a nie Claude, więc gry nic nie kosztują i nie zużywają limitu odpowiedzi.
- Wyniki i poziomy zostają w przeglądarce gracza.
- Słowa do wisielca: `public/games/words.js`. Rysunki do zgadywania: `public/games/sketches.js` (kontury z OpenMoji, CC BY-SA 4.0, jak rysunki w czacie).
- Nowa gra: plik w `public/games/` z polami `id`, `name`, `about`, `thumb` i `play`, dopisany do listy `GAMES` w `public/games.js`.

## Obrazy
W jednej wiadomości mogą być najwyżej 4 obrazy. Przeglądarka zmniejsza je do ok. 300 KB, a w bazie mieści się 250 ostatnich (razem do ok. 100 MB). Starsze znikają same. Limity: `lib/images.js`, a dla tabel, wykresów i innych dodatków `lib/blocks.js`.

## Co zmienić
- Logo: podmień `public/logo.png`, `public/mark.js` (kręcące się kółko), ikonki `favicon.svg`, `favicon.ico` i `icon.png` oraz `link.png` (podgląd linku)
- Domena: po zmianie popraw adres `og:image` w `public/index.html`
- Nazwa i modele: `public/config.js`, a nazwa także w `<title>` w `public/index.html` i `public/admin.html`
- Kolory: początek `public/style.css`
- Czcionka: `font:` przy `body` w `public/style.css` (Bradley Hand, a gdy urządzenie jej nie ma: Kalam z `public/fonts`)
