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

## Obrazy
W jednej wiadomości mogą być najwyżej 4 obrazy. Przeglądarka zmniejsza je do ok. 300 KB, a w bazie mieści się 250 ostatnich (razem do ok. 100 MB). Starsze znikają same. Limity: `lib/images.js`.

## Co zmienić
- Logo: podmień `public/logo.png`, `public/mark.js` (kręcące się kółko), ikonki `favicon.svg`, `favicon.ico` i `icon.png` oraz `link.png` (podgląd linku)
- Domena: po zmianie popraw adres `og:image` w `public/index.html`
- Nazwa i modele: `public/config.js`, a nazwa także w `<title>` w `public/index.html` i `public/admin.html`
- Kolory: początek `public/style.css`
- Czcionka: `font:` przy `body` w `public/style.css` (Bradley Hand, a gdy urządzenie jej nie ma: Kalam z `public/fonts`)
