import { describe, expect, it } from 'vitest';
import {
  canManageList,
  canRemoveItem,
  canRemoveMember,
  cleanListName,
  initialOf,
  inviteUrl,
  parseInviteCode,
  sharedListError,
  summarizeMembers,
  titleKey,
} from './shared-rules';

describe('parseInviteCode', () => {
  it('aceita 12 hexadecimais, ignorando espaços e maiúsculas', () => {
    expect(parseInviteCode('a1b2c3d4e5f6')).toBe('a1b2c3d4e5f6');
    expect(parseInviteCode('  A1B2C3D4E5F6 ')).toBe('a1b2c3d4e5f6');
  });

  it('recusa o que não tem a forma de um código', () => {
    expect(parseInviteCode('a1b2c3')).toBeNull();
    expect(parseInviteCode('zzzzzzzzzzzz')).toBeNull();
    expect(parseInviteCode('a1b2c3d4e5f6a')).toBeNull();
    expect(parseInviteCode(undefined)).toBeNull();
    expect(parseInviteCode('../../etc')).toBeNull();
  });
});

describe('inviteUrl', () => {
  it('monta o link de convite', () => {
    expect(inviteUrl('https://aurora.app', 'a1b2c3d4e5f6')).toBe('https://aurora.app/join/a1b2c3d4e5f6');
  });

  it('leva o idioma de quem convida, menos o inglês (o padrão)', () => {
    expect(inviteUrl('https://aurora.app', 'a1b2c3d4e5f6', 'pt-BR')).toBe('https://aurora.app/join/a1b2c3d4e5f6?lang=pt-BR');
    expect(inviteUrl('https://aurora.app', 'a1b2c3d4e5f6', 'en')).toBe('https://aurora.app/join/a1b2c3d4e5f6');
  });
});

describe('cleanListName', () => {
  it('apara os espaços e limita a 60 caracteres', () => {
    expect(cleanListName('  Viagem  ')).toBe('Viagem');
    expect(cleanListName('a'.repeat(60))).toBe('a'.repeat(60));
    expect(cleanListName('a'.repeat(61))).toBeNull();
    expect(cleanListName('   ')).toBeNull();
    expect(cleanListName(42)).toBeNull();
  });
});

describe('permissões', () => {
  it('só o admin gerencia a lista e remove colaboradores', () => {
    expect(canManageList('owner')).toBe(true);
    expect(canManageList('contributor')).toBe(false);
    expect(canRemoveMember('owner', 'contributor')).toBe(true);
    expect(canRemoveMember('owner', 'owner')).toBe(false);
    expect(canRemoveMember('contributor', 'contributor')).toBe(false);
  });

  it('colaborador remove só o que adicionou; o admin remove qualquer título', () => {
    expect(canRemoveItem('owner', 'ana', 'bia')).toBe(true);
    expect(canRemoveItem('owner', null, 'bia')).toBe(true);
    expect(canRemoveItem('contributor', 'bia', 'bia')).toBe(true);
    expect(canRemoveItem('contributor', 'ana', 'bia')).toBe(false);
    expect(canRemoveItem('contributor', null, 'bia')).toBe(false);
  });
});

describe('initialOf', () => {
  it('usa a primeira letra em maiúscula', () => {
    expect(initialOf('ana')).toBe('A');
    expect(initialOf('  édson')).toBe('É');
    expect(initialOf('😀 Sol')).toBe('😀');
  });

  it('sem nome vira "?"', () => {
    expect(initialOf(null)).toBe('?');
    expect(initialOf('   ')).toBe('?');
  });
});

describe('titleKey', () => {
  it('distingue filme e série com o mesmo id', () => {
    expect(titleKey({ mediaType: 'movie', tmdbId: 1 })).not.toBe(titleKey({ mediaType: 'tv', tmdbId: 1 }));
  });
});

describe('sharedListError', () => {
  it('traduz os erros do banco', () => {
    expect(sharedListError({ code: '23505', message: 'duplicate key' })).toBe('already_in_list');
    expect(sharedListError({ message: 'invalid_code' })).toBe('invalid_code');
    expect(sharedListError({ message: 'list_full' })).toBe('list_full');
    expect(sharedListError({ message: 'shared_list_full' })).toBe('shared_list_full');
    expect(sharedListError({ message: 'too_many_lists' })).toBe('too_many_lists');
    expect(sharedListError(new Error('network'))).toBe('unknown');
    expect(sharedListError(null)).toBe('unknown');
  });
});

describe('summarizeMembers', () => {
  it('lista os nomes e resume o excedente', () => {
    expect(summarizeMembers([])).toBe('');
    expect(summarizeMembers(['Você'])).toBe('Você');
    expect(summarizeMembers(['Você', 'Ana'], 3, 'e')).toBe('Você e Ana');
    expect(summarizeMembers(['Você', 'Ana', 'Bia'], 3, 'e')).toBe('Você, Ana e Bia');
    expect(summarizeMembers(['Você', 'Ana', 'Bia', 'Caio', 'Dani'], 3, 'e')).toBe('Você, Ana, Bia e +2');
  });
});
