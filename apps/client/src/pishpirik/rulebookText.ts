import { useLanguage, type Language } from '@/i18n';

/**
 * The short rulebook on Pishpirik's first screen, in both languages. It follows
 * docs/pishpirik-rules.md (the source of truth) and leaves out what the app does for you
 * (shuffling, dealing, the jack turned up at the deal). Change both when a rule changes.
 */
type Section = { title: string; body?: string[]; bullets?: string[] };

/** The pictures (drawn from the game's own cards): what happens when this card lands on this pile. */
export type SceneId =
  'same' | 'jack' | 'onlyTop' | 'emptyJack' | 'pishpirik' | 'jackPishpirik' | 'jackOnLone' | 'start';
export type Verdict = 'take' | 'stay' | 'pishpirik' | 'jackPishpirik' | 'ordinary';

export type RulebookText = {
  title: string;
  intro: string;
  back: string;
  /** The box on the first screen. */
  boxTitle: string;
  boxHint: string;
  played: string;
  sections: {
    goal: Section;
    round: Section;
    take: Section;
    pishpirik: Section;
    points: Section;
    end: Section;
    options: Section;
    tips: Section;
  };
  scenes: Record<SceneId, string>;
  verdicts: Record<Verdict, string>;
  /** The card points, row by row. */
  pointsTable: { what: string; points: string }[];
};

const en: RulebookText = {
  title: 'How to play Pishpirik',
  intro: 'The whole game in a few minutes, with pictures. The app deals, counts and keeps the score for you.',
  back: 'Pishpirik',
  boxTitle: 'How to play',
  boxHint: 'The rules in a few minutes, with pictures',
  played: 'played on',
  sections: {
    goal: {
      title: 'The goal',
      body: [
        'Take cards from the table and make pishpiriks. Cards and pishpiriks are worth points; points add up round after round, and the first to reach 121 (or the target you chose) wins.',
      ],
    },
    round: {
      title: 'A round',
      body: [
        'The round starts with 3 cards face down on the table and 1 face up on top of them. Everyone gets 4 cards. When all hands are empty, everyone gets 4 more, until the deck runs out.',
        'On your turn you play one card onto the table. Any card: you never have to take.',
      ],
    },
    take: {
      title: 'When you can take the cards',
      body: ['Only the card on top counts. Look at it, then at your hand:'],
      bullets: [
        'The same rank as the top card takes every card on the table.',
        'A jack takes every card on the table, whatever is on top.',
        'The first take of the round also takes the 3 hidden cards. Only your side sees them, unless you choose to show them.',
        'The cards you take are yours until the round ends; they count for points.',
      ],
    },
    pishpirik: {
      title: 'Pishpirik',
      body: [
        'When only one card is on the table and you take it with the same rank, that is a pishpirik: 10 points. A jack on a lone jack is a jack pishpirik: 15 points.',
      ],
      bullets: [
        'A jack on any other lone card is an ordinary take, with no bonus.',
        'The first take of the round is never a pishpirik: the 3 hidden cards lie under the top card.',
        'The last card of the round can make a pishpirik (an option, on unless you turn it off).',
        'Every pishpirik stays face up under its side’s cards, so everyone sees who has how many.',
      ],
    },
    points: {
      title: 'Points at the end of a round',
      body: ['Cards still on the table go to whoever took last. Then each side counts the cards it took:'],
      bullets: [
        'The most cards: 3 points (if two sides tie for the most, nobody gets them).',
        'Each pishpirik: 10 points; each jack pishpirik: 15.',
      ],
    },
    end: {
      title: 'Winning',
      body: [
        'Points add up from round to round. After a round, if a side has reached the target (101, 121 or 151), the side with the most points wins. A tie for the most shares the win.',
        'Play online gives you a choice: a short game of one round, or a game to 121.',
      ],
    },
    options: {
      title: 'Modes and options',
      bullets: [
        '1 v 1, three or four players each for themselves, or 2 v 2: partners sit opposite each other, and their cards and points count together.',
        'Rrëzimi (1 v 1 and 2 v 2): when you make a pishpirik and your opponent has one standing, they knock each other down right there: neither counts, and both cards are turned face down. If you make 3 and your opponent 1, you keep 2. Jack pishpiriks only knock down jack pishpiriks.',
        'Online, a turn lasts 15 seconds. If your time runs out, the game plays the best card it can find for you.',
      ],
    },
    tips: {
      title: 'Playing well',
      bullets: [
        'Keep a jack for a big pile, or for the end: the last take of the round also gets every card left on the table.',
        'After a take the table is empty, and the card you play lies alone: if the next player has the same rank, it is their pishpirik. Play a rank that is mostly gone.',
        'Count what has been played. When three 8s are out, the fourth 8 is safe to put down alone, and nobody can match it.',
        'Points are in the aces, the picture cards, the tens, 10♦ (worth 2) and 2♣. A pile with a few of them is worth a jack; a pile of small cards may not be.',
        'In 2 v 2, your partner plays right after the opponent who follows you. Think about what you leave for each of them.',
      ],
    },
  },
  scenes: {
    start: 'The start: 3 hidden cards, 1 face up on top.',
    same: 'Your 7 on a 7 on top: you take all four cards.',
    jack: 'A jack takes the table, whatever is on top.',
    onlyTop: 'There is a 7 on the table, but the top card is a 2: your 7 just lies there.',
    emptyJack: 'A jack on an empty table takes nothing: it stays there alone.',
    pishpirik: 'A lone 7, and you play a 7: pishpirik, 10 points.',
    jackPishpirik: 'A lone jack, and you play a jack: 15 points.',
    jackOnLone: 'A jack on a lone 9 takes it, but it is not a pishpirik.',
  },
  verdicts: {
    take: 'Takes the cards',
    stay: 'Stays on the table',
    pishpirik: 'Pishpirik +10',
    jackPishpirik: 'Jack pishpirik +15',
    ordinary: 'Takes it, no bonus',
  },
  pointsTable: [
    { what: 'Each ace, king, queen, jack', points: '1' },
    { what: 'Each 10 (10♦ is worth 2)', points: '1' },
    { what: '2♣', points: '1' },
    { what: 'All the cards together', points: '22' },
  ],
};

const sq: RulebookText = {
  title: 'Si luhet Pishpiriku',
  intro: 'E gjithë loja në pak minuta, me fotografi. Aplikacioni i ndan letrat, i numëron dhe i mban pikët për ty.',
  back: 'Pishpirik',
  boxTitle: 'Si luhet',
  boxHint: 'Rregullat në pak minuta, me fotografi',
  played: 'hedhur mbi',
  sections: {
    goal: {
      title: 'Qëllimi',
      body: [
        'Merr letra nga tavolina dhe bëj pishpirika. Letrat dhe pishpirikat vlejnë pikë; pikët mblidhen raund pas raundi, dhe fiton ai që arrin i pari 121 pikë (ose sa ke zgjedhur).',
      ],
    },
    round: {
      title: 'Një raund',
      body: [
        'Raundi fillon me 3 letra përmbys në tavolinë dhe 1 letër të kthyer sipër tyre. Secili merr 4 letra. Kur të gjithë i kanë hedhur, secili merr edhe 4, derisa të mbarojë pakoja.',
        'Kur të vjen radha, hedh një letër në tavolinë. Cilëndo letër: nuk je kurrë i detyruar të marrësh.',
      ],
    },
    take: {
      title: 'Kur mund t’i marrësh letrat',
      body: ['Vlen vetëm letra që është sipër. Shikoje atë, pastaj letrat në dorë:'],
      bullets: [
        'E njëjta letër me atë sipër i merr të gjitha letrat në tavolinë.',
        'Xhandari i merr të gjitha letrat në tavolinë, çfarëdo që të jetë sipër.',
        'Marrja e parë e raundit merr edhe 3 letrat e fshehura. I sheh vetëm ana jote, përveç nëse zgjedh t’ua tregosh.',
        'Letrat që merr janë të tuat deri në fund të raundit; ato numërohen për pikë.',
      ],
    },
    pishpirik: {
      title: 'Pishpiriku',
      body: [
        'Kur në tavolinë ka vetëm një letër dhe e merr me të njëjtën letër, kjo është pishpirik: 10 pikë. Xhandar mbi një xhandar të vetëm është pishpirik me xhandar: 15 pikë.',
      ],
      bullets: [
        'Xhandar mbi një letër tjetër të vetme është marrje e zakonshme, pa shpërblim.',
        'Marrja e parë e raundit nuk është kurrë pishpirik: 3 letrat e fshehura janë nën letrën sipër.',
        'Letra e fundit e raundit mund të bëjë pishpirik (opsion, i ndezur derisa ta fikësh).',
        'Çdo pishpirik mbetet i kthyer nën letrat e anës që e bëri, që të gjithë ta shohin kush sa ka.',
      ],
    },
    points: {
      title: 'Pikët në fund të raundit',
      body: [
        'Letrat që kanë mbetur në tavolinë i merr ai që mori i fundit. Pastaj çdo anë numëron letrat që ka marrë:',
      ],
      bullets: [
        'Më shumë letra: 3 pikë (nëse dy anë janë baras me më shumë, nuk i merr askush).',
        'Çdo pishpirik: 10 pikë; çdo pishpirik me xhandar: 15.',
      ],
    },
    end: {
      title: 'Fitorja',
      body: [
        'Pikët mblidhen nga raundi në raund. Pas një raundi, nëse një anë i ka arritur pikët e lojës (101, 121 ose 151), fiton ana me më shumë pikë. Barazimi për më shumë pikë e ndan fitoren.',
        'Te Luaj online zgjedh: lojë e shkurtër me një raund, ose lojë deri në 121.',
      ],
    },
    options: {
      title: 'Mënyrat dhe opsionet',
      bullets: [
        '1 kundër 1, tre ose katër lojtarë secili për vete, ose 2 kundër 2: shokët ulen përballë, dhe letrat e pikët e tyre numërohen bashkë.',
        'Rrëzimi (1 kundër 1 dhe 2 kundër 2): kur bën pishpirik dhe kundërshtari ka një në këmbë, rrëzojnë njëri-tjetrin aty për aty: asnjëri nuk numërohet, dhe të dyja letrat kthehen përmbys. Nëse ti bën 3 dhe kundërshtari 1, të mbeten 2. Pishpirikat me xhandar rrëzojnë vetëm pishpirika me xhandar.',
        'Online, një radhë zgjat 15 sekonda. Nëse të mbaron koha, loja hedh për ty letrën më të mirë që gjen.',
      ],
    },
    tips: {
      title: 'Si të luash mirë',
      bullets: [
        'Ruaje një xhandar për shumë letra, ose për fund: marrja e fundit e raundit merr edhe të gjitha letrat që kanë mbetur në tavolinë.',
        'Pas një marrjeje tavolina është bosh, dhe letra që hedh mbetet e vetme: nëse lojtari tjetër ka të njëjtën, është pishpiriku i tij. Hidh një letër që ka dalë pothuajse krejt.',
        'Numëro çfarë ka dalë. Kur kanë dalë tre 8-sha, 8-shi i katërt mund të hidhet vetëm pa rrezik: askush s’mund ta marrë me të njëjtën.',
        'Pikët janë te asët, figurat, dhjetëshet, 10♦ (vlen 2) dhe 2♣. Disa prej tyre në tavolinë e vlejnë një xhandar; disa letra të vogla ndoshta jo.',
        'Në 2 kundër 2, shoku yt luan menjëherë pas kundërshtarit që vjen pas teje. Mendo çfarë u lë secilit.',
      ],
    },
  },
  scenes: {
    start: 'Fillimi: 3 letra të fshehura, 1 e kthyer sipër.',
    same: '7-shi yt mbi një 7 sipër: i merr të katër letrat.',
    jack: 'Xhandari i merr letrat, çfarëdo që të jetë sipër.',
    onlyTop: 'Në tavolinë ka një 7, por sipër është një 2: 7-shi yt thjesht mbetet aty.',
    emptyJack: 'Xhandari në tavolinë bosh nuk merr asgjë: mbetet aty vetëm.',
    pishpirik: 'Një 7 i vetëm, dhe ti hedh 7: pishpirik, 10 pikë.',
    jackPishpirik: 'Një xhandar i vetëm, dhe ti hedh xhandar: 15 pikë.',
    jackOnLone: 'Xhandari mbi një 9 të vetëm e merr, por nuk është pishpirik.',
  },
  verdicts: {
    take: 'I merr letrat',
    stay: 'Mbetet në tavolinë',
    pishpirik: 'Pishpirik +10',
    jackPishpirik: 'Pishpirik me xhandar +15',
    ordinary: 'E merr, pa shpërblim',
  },
  pointsTable: [
    { what: 'Çdo as, mbret, mbretëreshë, xhandar', points: '1' },
    { what: 'Çdo 10 (10♦ vlen 2)', points: '1' },
    { what: '2♣', points: '1' },
    { what: 'Të gjitha letrat bashkë', points: '22' },
  ],
};

export const RULEBOOK_TEXT: Record<Language, RulebookText> = { en, sq };

export function useRulebookText(): RulebookText {
  return RULEBOOK_TEXT[useLanguage()];
}
