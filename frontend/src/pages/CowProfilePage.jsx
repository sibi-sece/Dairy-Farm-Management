import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import CowRelationships from "../components/CowRelationships.jsx";
import Icon from "../components/Icon.jsx";
import InseminationSection from "../components/InseminationSection.jsx";
import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";
import { cowApi } from "../services/api.js";
import { formatAge, formatDate } from "../utils/cow.js";
import { formatMilkCurrency } from "../utils/milk.js";

export default function CowProfilePage() {
  const { id } = useParams();
  const { t, language } = useLanguage();
  const copy = t.cowManagement;
  const [cow, setCow] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    cowApi
      .get(id)
      .then(setCow)
      .catch((loadError) => setError(loadError.message));
  }, [id]);

  if (error) {
    return (
      <PageLayout title={copy.profile}>
        <div className="form-alert" role="alert">
          {error}
        </div>
      </PageLayout>
    );
  }

  if (!cow) {
    return (
      <PageLayout title={copy.profile}>
        <div className="state-panel" role="status">{copy.loadingProfile}</div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title={cow.name}>
      <div className="profile-actions">
        <span className="cow-id">{cow.cowId}</span>
        <Link className="secondary-button" to={`/cows/${cow.id}/edit`}>
          {copy.editCow}
        </Link>
      </div>

      <div className="profile-layout">
        {cow.photoUrl ? (
          <img
            className="profile-photo"
            src={cow.photoUrl}
            alt={`${cow.name} ${copy.photoAlt}`}
          />
        ) : (
          <div
            className="profile-photo-placeholder"
            aria-label={copy.noPhoto}
          >
            <Icon name="cow" size={72} />
            <span>{copy.noPhoto}</span>
          </div>
        )}

        <dl className="profile-details">
          <div>
            <dt>{copy.cowId}</dt>
            <dd>{cow.cowId}</dd>
          </div>
          <div>
            <dt>{copy.name}</dt>
            <dd>{cow.name}</dd>
          </div>
          <div>
            <dt>{copy.breed}</dt>
            <dd>{cow.breed}</dd>
          </div>
          <div>
            <dt>{copy.dateOfBirth}</dt>
            <dd>{formatDate(cow.dateOfBirth, language)}</dd>
          </div>
          <div>
            <dt>{copy.age}</dt>
            <dd>{formatAge(cow.age, language)}</dd>
          </div>
          <div>
            <dt>{copy.ownershipType}</dt>
            <dd>
              {cow.ownershipType === "Purchased" ? copy.purchased : copy.ownBorn}
            </dd>
          </div>
          {cow.ownershipType === "Purchased" && (
            <>
              <div>
                <dt>{copy.purchasePrice}</dt>
                <dd>{formatMilkCurrency(cow.purchasePrice, language)}</dd>
              </div>
              <div>
                <dt>{copy.purchaseDate}</dt>
                <dd>{formatDate(cow.purchaseDate, language)}</dd>
              </div>
            </>
          )}
          <div>
            <dt>{t.calfManagement.previousCalves}</dt>
            <dd>{cow.previousCalfCount}</dd>
          </div>
          <div>
            <dt>{copy.registrationDate}</dt>
            <dd>{formatDate(cow.registrationDate, language)}</dd>
          </div>
        </dl>
      </div>

      <InseminationSection cowId={cow.id} />
      <CowRelationships cowId={cow.id} />
    </PageLayout>
  );
}
