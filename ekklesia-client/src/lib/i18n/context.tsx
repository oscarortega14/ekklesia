"use client"

import { createContext, useContext, useState, useEffect, ReactNode } from "react"
import { translations, Locale, TranslationKeys } from "./translations"

interface I18nContextType {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: string) => string
}

const I18nContext = createContext<I18nContextType | undefined>(undefined)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("es")

  useEffect(() => {
    const savedLocale = localStorage.getItem("locale") as Locale
    if (savedLocale && (savedLocale === "es" || savedLocale === "en")) {
      setLocaleState(savedLocale)
    }
  }, [])

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale)
    localStorage.setItem("locale", newLocale)
    document.documentElement.lang = newLocale
  }

  const t = (key: string): string => {
    const keys = key.split(".")
    let value: unknown = translations[locale]
    
    for (const k of keys) {
      if (value && typeof value === "object" && k in value) {
        value = (value as Record<string, unknown>)[k]
      } else {
        return key
      }
    }
    
    return typeof value === "string" ? value : key
  }

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  const context = useContext(I18nContext)
  if (!context) {
    throw new Error("useI18n must be used within an I18nProvider")
  }
  return context
}

const ROLE_LABEL_KEYS: Record<string, string> = {
  superadmin:  "roles.superadmin",
  lead_pastor: "roles.leadPastor",
  pastor:      "roles.pastor",
  assistant:   "roles.assistant",
}

/**
 * Returns a translator for role labels, e.g. roleLabel('lead_pastor').
 * Falls back to an empty string for unknown/empty roles.
 */
export function useRoleLabel() {
  const { t } = useI18n()
  return (role?: string | null): string => {
    const key = role ? ROLE_LABEL_KEYS[role] : undefined
    return key ? t(key) : ""
  }
}
