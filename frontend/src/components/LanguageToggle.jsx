import { useLanguage } from "../context/language-context.js";

export default function LanguageToggle() {
  const { language, changeLanguage, t } = useLanguage();

  return (
    <div className="language-control">
      <span className="language-label">{t.languageLabel}</span>
      <div className="language-toggle" aria-label={t.languageLabel}>
        <button
          type="button"
          className={language === "en" ? "active" : ""}
          aria-pressed={language === "en"}
          onClick={() => changeLanguage("en")}
        >
          {t.english}
        </button>
        <button
          type="button"
          className={language === "ta" ? "active" : ""}
          aria-pressed={language === "ta"}
          onClick={() => changeLanguage("ta")}
        >
          {t.tamil}
        </button>
      </div>
    </div>
  );
}
