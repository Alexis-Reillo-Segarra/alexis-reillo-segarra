/*
 * Who the portfolio is about, and where to find them. What it says is written in Markdown, in
 * src/content (content.config.ts).
 */
import type { Lang } from '../i18n/ui';
import type { CalendarDay } from '../utils/age';

type Localized = Record<Lang, string>;

export const profile = {
  name: 'Alexis Reillo',
  role: 'Product Engineer',
  email: 'alexisreillo12@gmail.com',
  linkedin: 'https://www.linkedin.com/in/alexis-reillo-segarra',
  github: 'https://github.com/Alexis-Reillo-Segarra',
  x: 'https://x.com/alexisreillo03',
} as const;

/** Beside the name, labelled in each language (fact.* in i18n/ui) */
export const facts = {
  /** Your birthday: the age shown is worked out from it, on the day it is in `timeZone`, so it goes up by
   * itself (utils/age.ts); on the day, it turns over as the page opens */
  born: { year: 2003, month: 5, day: 15 } satisfies CalendarDay,
  /** The clock's label */
  city: 'Alicante',
  /** Where you live, as each reader places it */
  place: { es: 'Alicante', en: 'Alicante, Spain' } satisfies Localized,
  /** Where you live: the clock's time, and the day your birthday is */
  timeZone: 'Europe/Madrid',
} as const;

/**
 * How each profile the contact links go to presents itself, copied from the profiles for the cards that
 * show them (Contact.astro). Nothing keeps them in step: change them here when a profile changes.
 */
export const profiles = {
  github: { name: 'Alexis', pronouns: 'he/him', bio: 'Training and Programming, this is my life' },
  x: { name: 'alexis', joined: { es: 'Se unió en diciembre de 2020', en: 'Joined December 2020' } satisfies Localized },
  linkedin: {
    name: 'Alexis Reillo Segarra',
    headline: 'Developer · .NET, TypeScript, Python | IA generativa: RAG, LLM, agentes | Arquitectura de software',
    place: { es: 'Alicante, Comunidad Valenciana, España', en: 'Alicante, Valencian Community, Spain' } satisfies Localized,
    at: ['Grupo gtt', 'IES Mare Nostrum'],
  },
} as const;
