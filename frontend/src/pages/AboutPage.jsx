import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";

export default function AboutPage() {
  const { t } = useLanguage();

  return (
    <PageLayout title={t.pages.about}>
      <dl className="about-details">
        <div>
          <dt>{t.about.ownerLabel}</dt>
          <dd>{t.about.ownerName}</dd>
        </div>
        <div>
          <dt>{t.about.applicationLabel}</dt>
          <dd>{t.about.applicationName}</dd>
        </div>
      </dl>
      <section className="about-description">
        <h2>{t.about.descriptionTitle}</h2>
        <p>{t.about.description}</p>
      </section>
    </PageLayout>
  );
}
