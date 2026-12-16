export const languages = { en: 'English', es: 'Español' } as const;
export type Lang = keyof typeof languages;

/** The other language, the one the switch goes to */
export const otherLang = (lang: Lang): Lang => (lang === 'es' ? 'en' : 'es');

/** The site's two pages, the portfolio and the privacy notice, at their address in each language. */
export type Page = 'home' | 'legal';
export const pages: Record<Page, Record<Lang, string>> = {
  home: { en: '/', es: '/es/' },
  legal: { en: '/privacy/', es: '/es/privacidad/' },
};

/** The portfolio's sections, in order: each one's name in a language (section.*) is also its anchor. */
export const sections = ['story', 'timeline', 'projects', 'contact'] as const;
export type Section = (typeof sections)[number];

export const ui = {
  es: {
    'meta.description':
      'Alexis Reillo, Product Engineer: construyo productos de principio a fin, con la IA como herramienta.',
    'nav.skip': 'Saltar al contenido',
    'nav.sections': 'Secciones',
    'section.story': 'historia',
    'section.timeline': 'trayectoria',
    'section.projects': 'proyectos',
    'section.contact': 'contacto',
    'fact.age': 'Edad',
    'fact.place': 'Ciudad',
    'projects.empty': 'Próximamente: los productos que construya, qué problema resuelve cada uno y qué consiguió.',
    'projects.code': 'código',
    'projects.demo': 'demo',
    'projects.writeup': 'artículo',
    'contact.lead': '¿Hablamos?',
    'contact.copy': 'Copiar el email',
    'legal.title': 'Privacidad y aviso legal',
    'legal.description': 'Qué datos trata esta web, por qué y cómo ejercer tus derechos. Sin cookies.',
    'legal.link': 'Privacidad',
    'palette.label': 'Menú de comandos',
    'palette.open': 'Abrir el menú de comandos',
    'palette.search': 'Buscar',
    'palette.theme': 'Tema claro u oscuro',
    'theme.toggle': 'Cambiar entre claro y oscuro',
    'bot.open': 'Abrir el chat',
    'chat.title': 'Asistente',
    'chat.hello': 'Pregúntame lo que quieras sobre Alexis: su experiencia, su stack o sus proyectos.',
    'chat.placeholder': 'Escribe una pregunta…',
    'chat.send': 'Enviar',
    'chat.stop': 'Parar',
    'chat.close': 'Cerrar el chat',
    'chat.note': 'Responde una IA con lo que cuenta esta web; puede equivocarse.',
    'chat.error': 'No he podido responder. Prueba otra vez en un momento.',
    'chat.limit': 'Has llegado al límite de preguntas por ahora. Vuelve en un rato.',
    'chat.sources': 'fuentes',
    'chat.you': 'Tú',
    'chat.assistant': 'Asistente',
    'mail.new': 'Mensaje nuevo',
    'mail.to': 'Para',
    'mail.subject': 'Asunto',
    'mail.send': 'Enviar',
  },
  en: {
    'meta.description': 'Alexis Reillo, Product Engineer. I build products end to end, with AI in my toolkit.',
    'nav.skip': 'Skip to content',
    'nav.sections': 'Sections',
    'section.story': 'about',
    'section.timeline': 'experience',
    'section.projects': 'projects',
    'section.contact': 'contact',
    'fact.age': 'Age',
    'fact.place': 'Location',
    'projects.empty': "Coming soon: what I'm building, the problem each project solves, and its impact.",
    'projects.code': 'code',
    'projects.demo': 'demo',
    'projects.writeup': 'write-up',
    'contact.lead': "Let's talk.",
    'contact.copy': 'Copy email address',
    'legal.title': 'Privacy policy and legal notice',
    'legal.description': 'What data this site collects, why, and what your rights are. No cookies.',
    'legal.link': 'Privacy',
    'palette.label': 'Command menu',
    'palette.open': 'Open the command menu',
    'palette.search': 'Search',
    'palette.theme': 'Toggle dark mode',
    'theme.toggle': 'Toggle dark mode',
    'bot.open': 'Open the chat',
    'chat.title': 'Assistant',
    'chat.hello': 'Ask me anything about Alexis: experience, stack, projects.',
    'chat.placeholder': 'Ask a question…',
    'chat.send': 'Send',
    'chat.stop': 'Stop',
    'chat.close': 'Close the chat',
    'chat.note': 'AI answers, based on this site. It can make mistakes.',
    'chat.error': 'Something went wrong. Try again in a moment.',
    'chat.limit': "You've reached the question limit for now. Try again later.",
    'chat.sources': 'sources',
    'chat.you': 'You',
    'chat.assistant': 'Assistant',
    'mail.new': 'New message',
    'mail.to': 'To',
    'mail.subject': 'Subject',
    'mail.send': 'Send',
  },
} as const satisfies Record<Lang, Record<string, string>>;

export type UiKey = keyof (typeof ui)['es'];

export function useTranslations(lang: Lang): (key: UiKey) => string {
  return (key) => ui[lang][key];
}
