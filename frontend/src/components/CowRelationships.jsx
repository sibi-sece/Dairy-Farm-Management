import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/language-context.js";
import { cowApi, cowRelationshipApi } from "../services/api.js";
import { formatAge } from "../utils/cow.js";

export default function CowRelationships({ cowId }) {
  const { language, t } = useLanguage();
  const copy = t.calfManagement;
  const [relationships, setRelationships] = useState(null);
  const [registeredCows, setRegisteredCows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedCalfId, setSelectedCalfId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [unlinkingCalfId, setUnlinkingCalfId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    const [nextRelationships, nextCows] = await Promise.all([
      cowRelationshipApi.get(cowId),
      cowApi.list(),
    ]);
    setRelationships(nextRelationships);
    setRegisteredCows(nextCows);
  }, [cowId]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");

    Promise.all([cowRelationshipApi.get(cowId), cowApi.list()])
      .then(([nextRelationships, nextCows]) => {
        if (active) {
          setRelationships(nextRelationships);
          setRegisteredCows(nextCows);
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [cowId]);

  const linkedCalfIds = useMemo(
    () => new Set(relationships?.calves.map((calf) => calf.id) ?? []),
    [relationships],
  );
  const availableCows = registeredCows.filter((cow) => cow.id !== cowId);
  const hasEligibleCow = availableCows.some((cow) => !cow.mother);

  const refresh = async () => {
    setError("");
    try {
      await loadData();
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  const handleLink = async (event) => {
    event.preventDefault();
    if (!selectedCalfId) {
      setError(copy.required);
      return;
    }

    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      await cowRelationshipApi.link(cowId, selectedCalfId);
      await loadData();
      setSelectedCalfId("");
      setIsFormOpen(false);
      setSuccess(copy.linkSuccess);
    } catch (linkError) {
      setError(linkError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnlink = async (calf) => {
    if (!window.confirm(copy.confirmUnlink)) {
      return;
    }

    setError("");
    setSuccess("");
    setUnlinkingCalfId(calf.id);
    try {
      await cowRelationshipApi.unlink(cowId, calf.id);
      await loadData();
      setSuccess(copy.unlinkSuccess);
    } catch (unlinkError) {
      setError(unlinkError.message);
    } finally {
      setUnlinkingCalfId("");
    }
  };

  if (isLoading) {
    return (
      <section className="cow-relationships" aria-labelledby="relationships-title">
        <h2 id="relationships-title">{copy.title}</h2>
        <div className="state-panel" role="status">
          {copy.loading}
        </div>
      </section>
    );
  }

  if (!relationships) {
    return (
      <section className="cow-relationships" aria-labelledby="relationships-title">
        <h2 id="relationships-title">{copy.title}</h2>
        <div className="form-alert" role="alert">
          {error}
          <button className="text-button" type="button" onClick={refresh}>
            {copy.retry}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="cow-relationships" aria-labelledby="relationships-title">
      <div className="relationship-heading">
        <h2 id="relationships-title">{copy.title}</h2>
        <button
          className="primary-button"
          type="button"
          onClick={() => {
            setIsFormOpen((open) => !open);
            setError("");
            setSuccess("");
          }}
        >
          {copy.addCalf}
        </button>
      </div>

      {success && (
        <div className="form-success" role="status">
          {success}
        </div>
      )}
      {error && (
        <div className="form-alert" role="alert">
          {error}
          <button className="text-button" type="button" onClick={refresh}>
            {copy.retry}
          </button>
        </div>
      )}

      <div className="mother-summary">
        <strong>{copy.mother}</strong>
        {relationships.mother ? (
          <Link
            to={`/cows/${relationships.mother.id}`}
            className="mother-profile-link"
          >
            <span className="cow-id">{relationships.mother.cowId}</span>
            <span>{relationships.mother.name}</span>
          </Link>
        ) : (
          <span>{copy.motherNotLinked}</span>
        )}
      </div>

      {isFormOpen && (
        <form className="relationship-form" onSubmit={handleLink}>
          <label>
            {copy.selectCalf}
            <select
              value={selectedCalfId}
              onChange={(event) => setSelectedCalfId(event.target.value)}
              disabled={isSaving || availableCows.length === 0}
              required
            >
              <option value="">{copy.chooseCow}</option>
              {availableCows.map((cow) => {
                const alreadyLinked = linkedCalfIds.has(cow.id);
                const hasAnotherMother =
                  Boolean(cow.mother) && !alreadyLinked;
                const disabled = alreadyLinked || hasAnotherMother;
                const status = alreadyLinked
                  ? ` — ${copy.alreadyLinked}`
                  : hasAnotherMother
                    ? ` — ${copy.hasMother}`
                    : "";

                return (
                  <option key={cow.id} value={cow.id} disabled={disabled}>
                    {cow.cowId} · {cow.name} · {cow.breed}
                    {status}
                  </option>
                );
              })}
            </select>
          </label>
          {availableCows.length === 0 || !hasEligibleCow ? (
            <p className="state-inline">{copy.noEligibleCows}</p>
          ) : null}
          <div className="relationship-form-actions">
            <button
              className="primary-button"
              type="submit"
              disabled={isSaving || !hasEligibleCow}
            >
              {isSaving ? copy.linking : copy.linkCalf}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => setIsFormOpen(false)}
              disabled={isSaving}
            >
              {copy.cancel}
            </button>
          </div>
        </form>
      )}

      <div className="calf-count-grid">
        <div>
          <span>{copy.registeredCalves}</span>
          <strong>{relationships.linkedCalfCount}</strong>
        </div>
        <div className="calf-count-total">
          <span>{copy.totalCalves}</span>
          <strong>{relationships.totalCalfCount}</strong>
        </div>
      </div>

      <div className="linked-calves">
        <h3>{copy.linkedCalves}</h3>
        {relationships.calves.length === 0 ? (
          <p className="state-inline">{copy.noCalves}</p>
        ) : (
          <ul className="linked-calf-list">
            {relationships.calves.map((calf) => (
              <li key={calf.id}>
                <Link
                  className="linked-calf-profile"
                  to={`/cows/${calf.id}`}
                >
                  <span className="cow-id">{calf.cowId}</span>
                  <strong>{calf.name}</strong>
                  <span>
                    {copy.breed}: {calf.breed}
                  </span>
                  <span>
                    {copy.age}: {formatAge(calf.age, language)}
                  </span>
                </Link>
                <button
                  className="danger-button"
                  type="button"
                  disabled={unlinkingCalfId === calf.id}
                  onClick={() => handleUnlink(calf)}
                >
                  {unlinkingCalfId === calf.id ? copy.unlinking : copy.unlink}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
