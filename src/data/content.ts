import type { Lang } from '../i18n/ui';

type Localized = Record<Lang, string>;

export const profile = {
  name: 'Alexis Reillo',
  role: 'Forward Deployed Engineer',
  email: 'alexisreillo12@gmail.com',
  linkedin: 'https://www.linkedin.com/in/alexis-reillo-segarra',
  github: 'https://github.com/Alexis-Reillo-Segarra',
  x: 'https://x.com/alexisreillo03',
};

/**
 * How each profile the contact links go to presents itself, copied from the profiles for the previews of
 * those links (Contact.astro). Nothing keeps them in step: change them here when a profile changes.
 */
export const profiles = {
  github: { name: 'Alexis', pronouns: 'he/him', bio: 'Training and Programming, this is my life' },
  x: { name: 'alexis', joined: { es: 'Se unió en diciembre de 2020', en: 'Joined December 2020' } as Localized },
  linkedin: {
    name: 'Alexis Reillo Segarra',
    headline: 'Developer · .NET, TypeScript, Python | IA generativa: RAG, LLM, agentes | Arquitectura de software',
    place: { es: 'Alicante, Comunidad Valenciana, España', en: 'Alicante, Valencian Community, Spain' } as Localized,
    at: ['Grupo gtt', 'IES Mare Nostrum'],
  },
};

/** The story, one paragraph per string. */
export const story: Record<Lang, string[]> = {
  es: [
    'Construyo productos de principio a fin: desde entender el problema hasta diseñar la solución, programarla, lanzarla y medir si de verdad sirve.',
    'Empecé en 2021 con el ciclo de Desarrollo de Aplicaciones Web en el IES Mare Nostrum, en Alicante. En 2023 llegó GFT Technologies: casi tres años como backend developer, construyendo la base sobre la que se sostiene un producto. Desde mayo de 2026 soy fullstack developer en Grupo gtt.',
    'La IA es mi herramienta favorita, no el objetivo: lo que me mueve es crear productos útiles, bien hechos y que la gente use de verdad. Aquí iré dejando lo que construya.',
    'Y bueno, en mi tiempo libre suelo perderme por alguna ruta de montaña, hacer deporte y, cómo no, tomarme un buen café.',
  ],
  en: [
    'I build products end to end: from understanding the problem to designing the solution, building it, shipping it and measuring whether it really helps.',
    'It started in 2021, studying Web Application Development at IES Mare Nostrum in Alicante. In 2023 came GFT Technologies: almost three years as a backend developer, building the foundations a product stands on. Since May 2026 I have been a fullstack developer at Grupo gtt.',
    'AI is my favourite tool, not the goal: what drives me is making products that are useful, well made and actually used. This is where I will share what I build.',
    'And in my free time I tend to lose myself on a mountain trail, do some sport and, of course, enjoy a good coffee.',
  ],
};

export interface Milestone {
  period: Localized;
  title: Localized;
  org: string;
}

/** Newest first. */
export const milestones: Milestone[] = [
  {
    period: { es: 'may. 2026 — hoy', en: 'May 2026 — now' },
    title: { es: 'Fullstack Developer', en: 'Fullstack Developer' },
    org: 'Grupo gtt',
  },
  {
    period: { es: 'jul. 2023 — may. 2026', en: 'Jul 2023 — May 2026' },
    title: { es: 'Backend Developer', en: 'Backend Developer' },
    org: 'GFT Technologies',
  },
  {
    period: { es: '2021 — 2023', en: '2021 — 2023' },
    title: {
      es: 'CFGS Desarrollo de Aplicaciones Web',
      en: 'Higher Vocational Degree in Web Application Development',
    },
    org: 'IES Mare Nostrum',
  },
];

export interface Project {
  name: string;
  year: string;
  /** The problem it solves and for whom, in a sentence or two. */
  summary: Localized;
  /** What it achieved, if there is something to show: users, time saved, revenue. */
  result?: Localized;
  code?: string;
  demo?: string;
  /** A post, notebook or paper about it. */
  writeup?: string;
}

/**
 * The products, newest first. While the list is empty the section says they are on the way. Each one
 * looks like this:
 *
 *   {
 *     name: 'Project name',
 *     year: '2026',
 *     summary: { es: 'Qué problema resuelve y para quién.', en: 'The problem it solves and for whom.' },
 *     result: { es: '1.200 usuarios en el primer mes', en: '1,200 users in the first month' },
 *     code: 'https://github.com/Alexis-Reillo-Segarra/project-name',
 *   },
 */
export const projects: Project[] = [];
