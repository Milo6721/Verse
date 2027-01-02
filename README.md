# Vena: czat z panelem admina

- `/` – czat: odwiedzający zadają pytania
- `/admin` – panel: logujesz się kodem i odpowiadasz

## Lokalnie
`ADMIN_CODE=twoj-kod npm run dev`, potem http://localhost:3000. Dane są tylko w pamięci i znikają po restarcie.

## Vercel
1. Na vercel.com wybierz Add New → Project i zaimportuj to repozytorium. Framework: Other, bez komendy build.
2. W Storage podłącz do projektu bazę **Upstash Redis**. Może to być ta sama baza, której używa inny projekt: wszystkie nazwy zaczynają się tu od `verse:` (to poprzednia nazwa strony; nie zmieniaj jej, bo znikną zapisane rozmowy). Zmienne `KV_REST_API_URL` i `KV_REST_API_TOKEN` powinny dodać się same.
3. W Settings → Environment Variables dodaj `ADMIN_CODE` ze swoim kodem. Najlepiej dłuższym niż 4 cyfry. Kodu nie ma w plikach i nie wpisuj go tam.
4. Zrób Redeploy, żeby zmienne zaczęły działać.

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

## Obrazy
W jednej wiadomości mogą być najwyżej 4 obrazy. Przeglądarka zmniejsza je do ok. 300 KB, a w bazie mieści się 250 ostatnich (razem do ok. 100 MB). Starsze znikają same. Limity: `lib/images.js`, a dla tabel, wykresów i innych dodatków `lib/blocks.js`.

## Co zmienić
- Logo: podmień `public/logo.png`, `public/mark.js` (kręcące się kółko), ikonki `favicon.svg`, `favicon.ico` i `icon.png` oraz `link.png` (podgląd linku)
- Domena: po zmianie popraw adres `og:image` w `public/index.html`
- Nazwa i modele: `public/config.js`, a nazwa także w `<title>` w `public/index.html` i `public/admin.html`
- Kolory: początek `public/style.css`
- Czcionka: `font:` przy `body` w `public/style.css` (Bradley Hand, a gdy urządzenie jej nie ma: Kalam z `public/fonts`)
