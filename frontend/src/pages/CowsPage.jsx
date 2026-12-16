import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AppHeader from "../components/AppHeader.jsx";
import CowCard from "../components/CowCard.jsx";
import Icon from "../components/Icon.jsx";
import { useLanguage } from "../context/language-context.js";
import { cowApi } from "../services/api.js";

export default function CowsPage() {
  const { t } = useLanguage();
  const copy = t.cowManagement;
  const [cows, setCows] = useState([]);
  const [search, setSearch] = useState("");
  const [breed, setBreed] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteInProgress = useRef(false);

  const loadCows = async () => {
    setIsLoading(true);
    setError("");

    try {
      setCows(await cowApi.list());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCows();
  }, []);

  const breeds = useMemo(
    () => [...new Set(cows.map((cow) => cow.breed))].sort(),
    [cows],
  );

  const visibleCows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return cows.filter((cow) => {
      const matchesSearch =
        !normalizedSearch ||
        cow.name.toLowerCase().includes(normalizedSearch) ||
        cow.cowId.toLowerCase().includes(normalizedSearch);
      const matchesBreed = !breed || cow.breed === breed;
      return matchesSearch && matchesBreed;
    });
  }, [breed, cows, search]);

  const handleDelete = async (cow) => {
    if (deleteInProgress.current) {
      return;
    }

    const confirmed = window.confirm(
      copy.deleteConfirm
        .replace("{name}", cow.name)
        .replace("{id}", cow.cowId),
    );

    if (!confirmed) {
      return;
    }

    deleteInProgress.current = true;
    setIsDeleting(true);
    setError("");
    setSuccess("");
    try {
      await cowApi.delete(cow.id);
      setSuccess(copy.deleteSuccess);
      await loadCows();
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      deleteInProgress.current = false;
      setIsDeleting(false);
    }
  };

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="page-container cow-page">
        <Link className="back-link" to="/">
          <span aria-hidden="true">←</span>
          {t.backToDashboard}
        </Link>

        <div className="page-heading-row">
          <div>
            <p className="dashboard-label">{copy.eyebrow}</p>
            <h1>{copy.records}</h1>
          </div>
          <Link className="primary-button compact-button" to="/cows/new">
            + {copy.registerCow}
          </Link>
        </div>

        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="form-success" role="status">
            {success}
          </div>
        )}

        {!isLoading && cows.length > 0 && (
          <div className="cow-filters">
            <label>
              {copy.search}
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={copy.searchPlaceholder}
              />
            </label>
            <label>
              {copy.breed}
              <select
                value={breed}
                onChange={(event) => setBreed(event.target.value)}
              >
                <option value="">{copy.allBreeds}</option>
                {breeds.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {isLoading ? (
          <div className="state-panel" role="status">
            {copy.loading}
          </div>
        ) : cows.length === 0 ? (
          <div className="state-panel">
            <span className="state-icon">
              <Icon name="cow" size={48} />
            </span>
            <h2>{copy.noCowsTitle}</h2>
            <p>{copy.noCowsDescription}</p>
            <Link className="primary-button" to="/cows/new">
              {copy.registerFirstCow}
            </Link>
          </div>
        ) : visibleCows.length === 0 ? (
          <div className="state-panel">
            <h2>{copy.noMatchesTitle}</h2>
            <p>{copy.noMatchesDescription}</p>
          </div>
        ) : (
          <div className="cow-grid">
            {visibleCows.map((cow) => (
              <CowCard
                key={cow.id}
                cow={cow}
                onDelete={handleDelete}
                isDeleting={isDeleting}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
