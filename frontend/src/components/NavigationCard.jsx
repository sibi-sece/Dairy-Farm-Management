import { Link } from "react-router-dom";
import Icon from "./Icon.jsx";

export default function NavigationCard({ to, icon, title, description }) {
  return (
    <Link className="navigation-card" to={to}>
      <span className={`card-icon ${icon}`}>
        <Icon name={icon} />
      </span>
      <span className="card-content">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      <span className="card-arrow" aria-hidden="true">
        →
      </span>
    </Link>
  );
}
