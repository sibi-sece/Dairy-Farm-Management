import { useMemo, useState } from "react";
import { translations } from "../i18n/translations.js";
import { LanguageContext } from "./language-context.js";

function getInitialLanguage() {
  const savedLanguage = localStorage.getItem("language");
  return savedLanguage === "ta" ? "ta" : "en";
}

export default function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(getInitialLanguage);

  const changeLanguage = (nextLanguage) => {
    setLanguage(nextLanguage);
    localStorage.setItem("language", nextLanguage);
  };

  const value = useMemo(
    () => ({
      language,
      changeLanguage,
      t: translations[language],
    }),
    [language],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
