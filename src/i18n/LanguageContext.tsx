import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { vi, en } from './translations';

export type Language = 'vi' | 'en';
export type TKey = keyof typeof vi;
export type Translate = (key: TKey, vars?: Record<string, string | number>) => string;

interface LanguageContextType {
  language: Language;
  /** BCP 47 locale for dates and times. */
  locale: string;
  setLanguage: (lang: Language) => void;
  t: Translate;
}

const LanguageContext = createContext<LanguageContextType>(null!);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setState] = useState<Language>(() => {
    try {
      return localStorage.getItem('hustmess_lang') === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = (lang: Language) => {
    setState(lang);
    try {
      localStorage.setItem('hustmess_lang', lang);
    } catch {
      // ignore
    }
  };

  const t = useCallback<Translate>(
    (key, vars) => {
      let out: string = (language === 'en' ? en : vi)[key] ?? key;
      for (const [name, value] of Object.entries(vars || {})) out = out.replace(`{${name}}`, () => String(value));
      return out;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, locale: language === 'en' ? 'en-GB' : 'vi-VN', setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
