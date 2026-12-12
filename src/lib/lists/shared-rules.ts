// Regras das listas compartilhadas, sem acesso a rede ou ao navegador (por isso são fáceis de testar).
// As mesmas regras valem no banco (RLS e funções, ver a migration shared_lists); aqui elas só decidem o que a tela mostra.

export type SharedRole = 'owner' | 'contributor';

export const MAX_LIST_NAME = 60;

// Código do link de convite: 12 caracteres hexadecimais (gerado no banco).
const INVITE_CODE_PATTERN = /^[a-f0-9]{12}$/;

// Aceita o código com espaços ou maiúsculas (quem copia à mão); devolve null se não tem a forma de um código.
export const parseInviteCode = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const code = value.trim().toLowerCase();
  return INVITE_CODE_PATTERN.test(code) ? code : null;
};

// Link que a pessoa compartilha: abre o Aurora já com a lista. Fora do inglês, leva o idioma de quem convida
// (`?lang=`): quem gera a prévia do link (app de mensagens) não tem cookie, e a prévia sai no idioma do convite.
export const inviteUrl = (origin: string, code: string, lang?: string): string =>
  `${origin}/join/${code}${lang && lang !== 'en' ? `?lang=${encodeURIComponent(lang)}` : ''}`;

// Nome da lista: sem espaços nas pontas, de 1 a 60 caracteres. Devolve null se não serve.
export const cleanListName = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= MAX_LIST_NAME ? name : null;
};

// Só o admin renomeia, apaga a lista e remove colaboradores.
export const canManageList = (role: SharedRole): boolean => role === 'owner';

// Cada um remove o título que adicionou; o admin remove qualquer um.
export const canRemoveItem = (role: SharedRole, addedBy: string | null, userId: string): boolean =>
  role === 'owner' || (addedBy !== null && addedBy === userId);

// O admin remove colaboradores (nunca a si mesmo: ele apaga a lista).
export const canRemoveMember = (role: SharedRole, memberRole: SharedRole): boolean =>
  role === 'owner' && memberRole === 'contributor';

// Inicial maiúscula do nome (para a bolinha no card). Sem nome: "?".
export const initialOf = (name: string | null | undefined): string => {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
};

// Quem já está na lista (título repetido não entra de novo): chave "movie:123".
export const titleKey = (item: { mediaType: string; tmdbId: number }): string => `${item.mediaType}:${item.tmdbId}`;

// Erros de negócio que o banco devolve (raise exception) → código estável para a tela traduzir.
export type SharedListError =
  | 'invalid_code'
  | 'list_full'
  | 'too_many_lists'
  | 'shared_list_full'
  | 'already_in_list'
  | 'unknown';

export const sharedListError = (error: unknown): SharedListError => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  // 23505: violação de unique (título repetido na lista).
  if (code === '23505') return 'already_in_list';
  const text = message ?? '';
  for (const known of ['invalid_code', 'list_full', 'too_many_lists', 'shared_list_full'] as const) {
    // "shared_list_full" contém "list_full": testa o mais específico primeiro.
    if (known === 'list_full' && text.includes('shared_list_full')) continue;
    if (text.includes(known)) return known;
  }
  return 'unknown';
};

// Resumo dos nomes para o cabeçalho: "Você", "Você e Ana", "Você, Ana e Bia", "Você, Ana, Bia e +2".
export const summarizeMembers = (names: string[], max = 3, joiner = 'and'): string => {
  if (names.length <= max) {
    return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${joiner} ${names[names.length - 1]}`;
  }
  return `${names.slice(0, max).join(', ')} ${joiner} +${names.length - max}`;
};
