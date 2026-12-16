import { useLanguage } from "../context/language-context.js";

export default function ComingSoon() {
  const { t } = useLanguage();

  return (
    <div className="coming-soon" role="status">
      <span className="coming-soon-badge">{t.comingSoon}</span>
      <p>{t.comingSoonDescription}</p>
    </div>
  );
}
