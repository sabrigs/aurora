import { describe, expect, it } from 'vitest';
import type { SystemKind } from '../types';
import { currentStatus, menuFor, seriesTargetStatus } from './rules';

const kinds = (...list: SystemKind[]) => new Set<SystemKind>(list);

describe('menuFor', () => {
  it('fora das listas não há opções', () => {
    expect(menuFor(kinds(), 'movie')).toEqual([]);
  });

  it('To watch: filme pode ir para Watching; série não (vem dos episódios)', () => {
    expect(menuFor(kinds('to_watch'), 'movie')).toEqual([
      'remove-to-watch',
      'mark-watching',
      'mark-watched',
      'mark-favorite',
    ]);
    expect(menuFor(kinds('to_watch'), 'tv')).toEqual(['remove-to-watch', 'mark-watched', 'mark-favorite']);
  });

  it('Watching', () => {
    expect(menuFor(kinds('watching'), 'tv')).toEqual(['remove-watching', 'mark-watched', 'mark-favorite']);
  });

  it('Watched alterna entre favoritar e desfavoritar', () => {
    expect(menuFor(kinds('watched'), 'movie')).toEqual(['remove-watched', 'mark-favorite']);
    expect(menuFor(kinds('watched', 'favorites'), 'movie')).toEqual(['remove-watched', 'remove-favorite']);
  });
});

describe('currentStatus', () => {
  it('devolve a lista de status e ignora Favorites', () => {
    expect(currentStatus(kinds('watched', 'favorites'))).toBe('watched');
    expect(currentStatus(kinds('favorites'))).toBeNull();
    expect(currentStatus(kinds())).toBeNull();
  });
});

describe('seriesTargetStatus', () => {
  const progress = (watchedCount: number, airedTotal = 10, ended = false) => ({ watchedCount, airedTotal, ended });

  it('primeiro episódio marcado numa série fora das listas → Watching', () => {
    expect(seriesTargetStatus(progress(1), null)).toBe('watching');
  });

  it('nenhum episódio: fora das listas fica fora; em uma lista volta para To watch', () => {
    expect(seriesTargetStatus(progress(0), null)).toBeNull();
    expect(seriesTargetStatus(progress(0), 'watching')).toBe('to_watch');
    expect(seriesTargetStatus(progress(0), 'watched')).toBe('to_watch');
  });

  it('todos os lançados: Watched se a série terminou; senão segue em Watching (em dia)', () => {
    expect(seriesTargetStatus(progress(10, 10, true), 'watching')).toBe('watched');
    expect(seriesTargetStatus(progress(10, 10, false), 'to_watch')).toBe('watching');
    expect(seriesTargetStatus(progress(10, 10, false), 'watching')).toBeNull();
  });

  it('sem episódios lançados, nunca conta como completa', () => {
    expect(seriesTargetStatus(progress(1, 0, true), null)).toBe('watching');
  });

  it('já no status certo: nada a fazer', () => {
    expect(seriesTargetStatus(progress(3), 'watching')).toBeNull();
    expect(seriesTargetStatus(progress(0), 'to_watch')).toBeNull();
  });
});
