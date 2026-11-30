export const languages = { en: 'English', es: 'Español' } as const;
export type Lang = keyof typeof languages;

export const paths: Record<Lang, string> = { en: '/', es: '/es/' };

/** The site's two pages, the home and the privacy notice, at their address in each language. */
export type Page = 'home' | 'legal';
export const pages: Record<Page, Record<Lang, string>> = {
  home: paths,
  legal: { en: '/privacy/', es: '/es/privacidad/' },
};

export const ui = {
  es: {
    'meta.description':
      'Alexis Reillo, Product Engineer: construyo productos de principio a fin, con la IA como herramienta.',
    'nav.skip': 'Saltar al contenido',
    'nav.sections': 'Secciones',
    'nav.language': 'Idioma',
    'nav.story': 'historia',
    'nav.projects': 'proyectos',
    'nav.contact': 'contacto',
    'story.timeline': 'Trayectoria',
    'projects.empty': 'Próximamente: los productos que construya, qué problema resuelve cada uno y qué consiguió.',
    'projects.code': 'código',
    'projects.demo': 'demo',
    'projects.writeup': 'artículo',
    'contact.lead': '¿Hablamos?',
    'legal.title': 'Privacidad y aviso legal',
    'legal.description': 'Qué datos trata esta web, por qué y cómo ejercer tus derechos. Sin cookies.',
    'legal.file': 'privacidad',
    'status.legal': 'Privacidad',
    'status.mute': 'Silenciar el prado',
    'mail.new': 'Mensaje nuevo',
    'mail.to': 'Para',
    'mail.subject': 'Asunto',
    'mail.send': 'Enviar',
    'rope.label': 'Tirar de la cuerda',
  },
  en: {
    'meta.description': 'Alexis Reillo, Product Engineer: I build products end to end, with AI as a tool.',
    'nav.skip': 'Skip to content',
    'nav.sections': 'Sections',
    'nav.language': 'Language',
    'nav.story': 'story',
    'nav.projects': 'projects',
    'nav.contact': 'contact',
    'story.timeline': 'Timeline',
    'projects.empty': 'Coming soon: the products I build, the problem each one solves and what it achieved.',
    'projects.code': 'code',
    'projects.demo': 'demo',
    'projects.writeup': 'write-up',
    'contact.lead': 'Shall we talk?',
    'legal.title': 'Privacy and legal notice',
    'legal.description': 'What data this site processes, why, and how to exercise your rights. No cookies.',
    'legal.file': 'privacy',
    'status.legal': 'Privacy',
    'status.mute': 'Mute the meadow',
    'mail.new': 'New message',
    'mail.to': 'To',
    'mail.subject': 'Subject',
    'mail.send': 'Send',
    'rope.label': 'Pull the cord',
  },
} as const;

export type UiKey = keyof (typeof ui)['es'];

export function useTranslations(lang: Lang) {
  return (key: UiKey) => ui[lang][key];
}
