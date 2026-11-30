export const languages = { en: 'English', es: 'Español' } as const;
export type Lang = keyof typeof languages;

export const paths: Record<Lang, string> = { en: '/', es: '/es/' };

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
