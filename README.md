# Verse: czat z panelem admina

- `/` – czat: odwiedzający zadają pytania
- `/admin` – panel: logujesz się kodem i odpowiadasz

## Lokalnie
`npm run dev`, potem http://localhost:3000. Kod do panelu: `1111`. Dane są tylko w pamięci i znikają po restarcie.

## Vercel
1. Na vercel.com wybierz Add New → Project i zaimportuj to repozytorium. Framework: Other, bez komendy build.
2. W projekcie otwórz Storage, dodaj **Upstash Redis** i podłącz go do projektu. Zmienne `KV_REST_API_URL` i `KV_REST_API_TOKEN` powinny dodać się same.
3. W Settings → Environment Variables dodaj `ADMIN_CODE` ze swoim kodem. Najlepiej dłuższym niż 4 cyfry.
4. Zrób Redeploy, żeby zmienne zaczęły działać.

## Co zmienić
- Logo: podmień `public/logo.png`
- Nazwa: `public/config.js`
- Kolory: początek `public/style.css`
- Czcionka: `font:` przy `body` w `public/style.css` (Bradley Hand, a gdy urządzenie jej nie ma: Kalam z `public/fonts`)
