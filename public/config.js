// Nazwa strony. Zmień tutaj, a zmieni się wszędzie (oprócz <title> w plikach .html).
export const NAME = 'Vena';

// Od czego zaczyna nowa osoba: false to Actual intelligence, true to Artificial intelligence. Potem strona pamięta jej wybór.
export const START_WITH_AI = false;

// Po ilu minutach bez odpowiedzi w Actual intelligence strona zaproponuje przełączenie na Artificial intelligence. Sama nigdy nie przełącza.
export const SUGGEST_AI_AFTER = 3;

// Co widzi ktoś, kto czeka na odpowiedź, gdy admin wybierze to w menu „Aa”. Można dopisać własne (id: małe litery bez polskich znaków).
export const DOING = [
  { id: 'search', text: 'Szukam w internecie' },
  { id: 'look', text: 'Oglądam zdjęcie' },
  { id: 'read', text: 'Czytam' },
  { id: 'count', text: 'Liczę' },
  { id: 'draw', text: 'Rysuję' },
  { id: 'check', text: 'Sprawdzam' },
];

// Modele do wyboru. Wybór zmienia tylko nazwę na ekranie i jest zapamiętany w przeglądarce.
export const MODELS = [
  { id: 'ultra', name: 'V Ultra Plus', about: 'For the hardest questions', icon: '<path d="M8.700 3.800c.6 4.200 2 5.900 6.100 6.500-4.100.6-5.500 2.300-6.100 6.500-.6-4.200-2-5.900-6.100-6.500 4.100-.6 5.500-2.300 6.100-6.500zM15.700 2.700v4M13.700 4.700h4"/>' },
  { id: 'snajdon', name: 'Snajdon 5.6', about: 'For everyday questions', icon: '<path d="M2.500 16 8 5.500l3.600 6.600M9.800 9.300l1-.9 1 .9M10 16l3.800-7L17.500 16zM2.500 16H10"/>' },
  { id: 'prodesk', name: 'Prodesk 5.0', about: 'For work and documents', icon: '<path d="M4 3.500h12a1 1 0 0 1 1 1v7.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4.500a1 1 0 0 1 1-1zM10 13v3.500M6.500 16.500h7M6.500 6.800h7M6.500 9.700h4"/>' },
  { id: 'hype', name: 'Hype', about: 'For fast responses', icon: '<path d="M11.500 2.500 4.800 11.300h4.700l-1 6.200 6.700-8.800h-4.700z"/>' },
  { id: 'vortex', name: 'Vortex 3.5', about: 'For wild ideas', icon: '<path d="M10.300 10.300c.9-.5.5-1.900-.7-1.900-1.700 0-2.600 1.700-1.900 3.200 1 2.100 4 2.200 5.400.3 1.700-2.400.5-5.700-2.400-6.500C7 4.300 3.600 7 3.600 10.700c0 3.500 2.700 6.300 6.300 6.300 2 0 3.800-.8 5.100-2"/>' },
  { id: 'nokturn', name: 'Nokturn 2.0', about: 'For late-night questions', icon: '<path d="M16.800 11.800A7 7 0 1 1 8.300 3.200a5.600 5.600 0 0 0 8.500 8.600z"/>' },
];
