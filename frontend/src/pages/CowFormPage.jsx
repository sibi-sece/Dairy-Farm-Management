import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import CowForm from "../components/CowForm.jsx";
import PageLayout from "../components/PageLayout.jsx";
import { useLanguage } from "../context/language-context.js";
import { cowApi } from "../services/api.js";

export default function CowFormPage() {
  const { t } = useLanguage();
  const copy = t.cowManagement;
  const { id } = useParams();
  const navigate = useNavigate();
  const [cow, setCow] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) {
      return;
    }

    cowApi
      .get(id)
      .then(setCow)
      .catch((loadError) => setError(loadError.message))
      .finally(() => setIsLoading(false));
  }, [id]);

  const handleSaved = (savedCow) => {
    navigate(`/cows/${savedCow.id}`);
  };

  if (isLoading) {
    return (
      <PageLayout title={copy.editCow}>
        <div className="state-panel" role="status">{t.cowForm.saving}</div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title={id ? copy.editCow : copy.registerCow}>
      {error ? (
        <div className="form-alert" role="alert">
          {error}
        </div>
      ) : (
        <>
          {id && (
            <div className="form-context">
              <span>{cow?.cowId}</span>
              <Link to={`/cows/${id}`}>{copy.viewProfile}</Link>
            </div>
          )}
          <CowForm cow={cow} onSaved={handleSaved} />
        </>
      )}
    </PageLayout>
  );
}
