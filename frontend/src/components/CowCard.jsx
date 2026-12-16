import { Link } from "react-router-dom";
import { useLanguage } from "../context/language-context.js";
import { formatAge } from "../utils/cow.js";
import Icon from "./Icon.jsx";

export default function CowCard({ cow, onDelete, isDeleting = false }) {
  const { t, language } = useLanguage();
  const copy = t.cowManagement;

  return (
    <article className="cow-card">
      <Link className="cow-card-main" to={`/cows/${cow.id}`}>
        {cow.photoUrl ? (
          <img
            className="cow-card-photo"
            src={cow.photoUrl}
            alt={`${cow.name} ${copy.cow}`}
          />
        ) : (
          <span className="cow-card-placeholder" aria-hidden="true">
            <Icon name="cow" size={42} />
          </span>
        )}
        <span className="cow-card-details">
          <span className="cow-id">{cow.cowId}</span>
          <strong>{cow.name}</strong>
          <span>{cow.breed}</span>
          <span>
            {copy.age}: {formatAge(cow.age, language)}
          </span>
          <span className="ownership-badge">
            {cow.ownershipType === "Purchased" ? copy.purchased : copy.ownBorn}
          </span>
        </span>
      </Link>
      <div className="cow-card-actions">
        <Link className="secondary-button" to={`/cows/${cow.id}/edit`}>
          {copy.edit}
        </Link>
        <button
          className="danger-button"
          type="button"
          disabled={isDeleting}
          onClick={() => onDelete(cow)}
        >
          {copy.delete}
        </button>
      </div>
    </article>
  );
}
