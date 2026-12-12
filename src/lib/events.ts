// Nomes dos eventos que as telas trocam entre si (window/document). Um lugar só: sem string solta espalhada.

// Alguma lista do usuário mudou (título adicionado, movido ou removido).
export const LISTS_CHANGED_EVENT = 'aurora:lists-changed';
// Uma lista compartilhada mudou (criada, renomeada, apagada, com título novo ou com outra pessoa).
export const SHARED_LISTS_CHANGED_EVENT = 'aurora:shared-lists-changed';
// O status de uma série mudou pelo progresso dos episódios (detail: { tmdbId, mediaType }).
export const TITLE_STATUS_EVENT = 'aurora:title-status-changed';
// O progresso de episódios de uma série mudou (detail: { tmdbId }).
export const EPISODES_CHANGED_EVENT = 'aurora:episodes-changed';
// Filtros do Explore mudaram (detail: ExploreFilters).
export const FILTERS_EVENT = 'aurora:filters';
// Busca da navbar (detail: { query, immediate }).
export const SEARCH_EVENT = 'aurora:search';
