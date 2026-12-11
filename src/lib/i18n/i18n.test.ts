import { describe, expect, it } from 'vitest';
import { isLang, serverT, toLang, tmdbLanguage, translate } from './index';
import { messages } from './messages';

describe('translate', () => {
  it('troca {parâmetros} e mantém o placeholder quando falta o valor', () => {
    expect(translate('en', 'action.inLists', { title: 'Dune' })).toContain('Dune');
    expect(translate('en', 'action.inList', { title: 'Dune' })).toContain('{list}');
  });

  it('traduz para o português', () => {
    expect(translate('pt-BR', 'nav.home')).toBe('Início');
  });
});

describe('mensagens', () => {
  it('inglês e português têm exatamente as mesmas chaves', () => {
    expect(Object.keys(messages['pt-BR']).sort()).toEqual(Object.keys(messages.en).sort());
  });

  it('nenhum texto está vazio', () => {
    for (const lang of ['en', 'pt-BR'] as const) {
      for (const [key, text] of Object.entries(messages[lang])) {
        expect(text.trim(), `${lang}:${key}`).not.toBe('');
      }
    }
  });

  it('os parâmetros {x} são os mesmos nas duas línguas', () => {
    const params = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const key of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      expect(params(messages['pt-BR'][key]), key).toEqual(params(messages.en[key]));
    }
  });
});

describe('idioma', () => {
  it('valida e normaliza o valor do cookie', () => {
    expect(isLang('pt-BR')).toBe(true);
    expect(isLang('fr')).toBe(false);
    expect(toLang('fr')).toBe('en');
    expect(toLang(undefined)).toBe('en');
    expect(tmdbLanguage('pt-BR')).toBe('pt-BR');
    expect(tmdbLanguage('en')).toBe('en-US');
  });

  it('serverT usa o idioma do request e cai no padrão se vier inválido', () => {
    expect(serverT({ lang: 'pt-BR' })('nav.home')).toBe('Início');
    expect(serverT({})('nav.home')).toBe('Home');
  });
});
