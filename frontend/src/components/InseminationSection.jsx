import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "../context/language-context.js";
import {
  inseminationApi,
  semenColourMappingApi,
} from "../services/api.js";
import { formatMilkDate } from "../utils/milk.js";

const EMPTY_RECORD = {
  doctorName: "",
  tubeColour: "",
  breed: "",
  inseminationDate: "",
  attemptNumber: "1",
  notes: "",
};

const EMPTY_MAPPING = {
  tubeColour: "",
  breed: "",
};

function getColourKey(value) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function toRecordValues(record) {
  return {
    doctorName: record.doctorName,
    tubeColour: record.tubeColour,
    breed: record.breed,
    inseminationDate: record.inseminationDate.slice(0, 10),
    attemptNumber: String(record.attemptNumber),
    notes: record.notes ?? "",
  };
}

function formatDate(value) {
  return formatMilkDate(value);
}

export default function InseminationSection({ cowId }) {
  const { t } = useLanguage();
  const copy = t.insemination;
  const [records, setRecords] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [loadingMappings, setLoadingMappings] = useState(true);
  const [recordError, setRecordError] = useState("");
  const [mappingError, setMappingError] = useState("");
  const [recordSuccess, setRecordSuccess] = useState("");
  const [mappingSuccess, setMappingSuccess] = useState("");
  const [isRecordFormOpen, setIsRecordFormOpen] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState("");
  const [recordValues, setRecordValues] = useState(EMPTY_RECORD);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [isMappingsOpen, setIsMappingsOpen] = useState(false);
  const [mappingValues, setMappingValues] = useState(EMPTY_MAPPING);
  const [editingMappingId, setEditingMappingId] = useState("");
  const [isSavingMapping, setIsSavingMapping] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoadingRecords(true);
    setRecordError("");
    try {
      setRecords(await inseminationApi.list(cowId));
    } catch (error) {
      setRecordError(error.message);
    } finally {
      setLoadingRecords(false);
    }
  }, [cowId]);

  const loadMappings = useCallback(async () => {
    setLoadingMappings(true);
    setMappingError("");
    try {
      setMappings(await semenColourMappingApi.list());
    } catch (error) {
      setMappingError(error.message);
    } finally {
      setLoadingMappings(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
    loadMappings();
  }, [loadMappings, loadRecords]);

  const sortedRecords = useMemo(
    () =>
      [...records].sort(
        (left, right) =>
          new Date(right.inseminationDate) - new Date(left.inseminationDate),
      ),
    [records],
  );

  const findMapping = (colour) =>
    mappings.find(
      (mapping) => getColourKey(mapping.tubeColour) === getColourKey(colour),
    );

  const openNewRecordForm = () => {
    setEditingRecordId("");
    setRecordValues(EMPTY_RECORD);
    setRecordError("");
    setRecordSuccess("");
    setIsRecordFormOpen(true);
  };

  const openEditRecordForm = (record) => {
    setEditingRecordId(record.id);
    setRecordValues(toRecordValues(record));
    setRecordError("");
    setRecordSuccess("");
    setIsRecordFormOpen(true);
  };

  const updateRecordField = (event) => {
    const { name, value } = event.target;
    setRecordValues((current) => {
      if (name === "tubeColour") {
        return {
          ...current,
          tubeColour: value,
          breed: findMapping(value)?.breed ?? "",
        };
      }
      return { ...current, [name]: value };
    });
    setRecordError("");
  };

  const handleRecordSubmit = async (event) => {
    event.preventDefault();
    if (
      !recordValues.doctorName.trim() ||
      !recordValues.tubeColour.trim() ||
      !recordValues.breed.trim() ||
      !recordValues.inseminationDate ||
      !recordValues.attemptNumber
    ) {
      setRecordError(copy.required);
      return;
    }

    setIsSavingRecord(true);
    setRecordError("");
    setRecordSuccess("");
    const payload = {
      ...recordValues,
      attemptNumber: Number(recordValues.attemptNumber),
    };

    try {
      if (editingRecordId) {
        await inseminationApi.update(editingRecordId, payload);
        setRecordSuccess(copy.updateSuccess);
      } else {
        await inseminationApi.create(cowId, payload);
        setRecordSuccess(copy.saveSuccess);
      }
      setIsRecordFormOpen(false);
      setEditingRecordId("");
      setRecordValues(EMPTY_RECORD);
      await loadRecords();
    } catch (error) {
      setRecordError(error.message);
    } finally {
      setIsSavingRecord(false);
    }
  };

  const handleRecordDelete = async (record) => {
    if (!window.confirm(copy.confirmDeleteRecord)) {
      return;
    }
    setRecordError("");
    setRecordSuccess("");
    try {
      await inseminationApi.delete(record.id);
      setRecordSuccess(copy.deleteSuccess);
      await loadRecords();
    } catch (error) {
      setRecordError(error.message);
    }
  };

  const resetMappingForm = () => {
    setEditingMappingId("");
    setMappingValues(EMPTY_MAPPING);
  };

  const handleMappingSubmit = async (event) => {
    event.preventDefault();
    if (!mappingValues.tubeColour.trim() || !mappingValues.breed.trim()) {
      setMappingError(copy.required);
      return;
    }

    setIsSavingMapping(true);
    setMappingError("");
    setMappingSuccess("");
    try {
      if (editingMappingId) {
        await semenColourMappingApi.update(editingMappingId, mappingValues);
        setMappingSuccess(copy.mappingUpdated);
      } else {
        await semenColourMappingApi.create(mappingValues);
        setMappingSuccess(copy.mappingAdded);
      }
      resetMappingForm();
      await loadMappings();
    } catch (error) {
      setMappingError(error.message);
    } finally {
      setIsSavingMapping(false);
    }
  };

  const handleMappingDelete = async (mapping) => {
    if (!window.confirm(copy.confirmDeleteMapping)) {
      return;
    }
    setMappingError("");
    setMappingSuccess("");
    try {
      await semenColourMappingApi.delete(mapping.id);
      setMappingSuccess(copy.mappingDeleted);
      if (editingMappingId === mapping.id) {
        resetMappingForm();
      }
      await loadMappings();
    } catch (error) {
      setMappingError(error.message);
    }
  };

  const openEditMappingForm = (mapping) => {
    setEditingMappingId(mapping.id);
    setMappingValues({
      tubeColour: mapping.tubeColour,
      breed: mapping.breed,
    });
    setMappingError("");
    setMappingSuccess("");
  };

  return (
    <section className="insemination-section" aria-labelledby="insemination-title">
      <div className="insemination-heading">
        <h2 id="insemination-title">{copy.history}</h2>
        <div className="insemination-heading-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => setIsMappingsOpen((open) => !open)}
          >
            {isMappingsOpen ? copy.hideMappings : copy.manageMappings}
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={openNewRecordForm}
          >
            {copy.addRecord}
          </button>
        </div>
      </div>

      {recordSuccess && (
        <div className="form-success" role="status">
          {recordSuccess}
        </div>
      )}
      {recordError && !isRecordFormOpen && (
        <div className="form-alert" role="alert">
          {recordError}
          <button className="text-button" type="button" onClick={loadRecords}>
            {copy.retry}
          </button>
        </div>
      )}

      {isRecordFormOpen && (
        <form className="insemination-form" onSubmit={handleRecordSubmit}>
          <h3>{editingRecordId ? copy.editRecord : copy.addRecord}</h3>
          {recordError && (
            <div className="form-alert" role="alert">
              {recordError}
            </div>
          )}
          <div className="form-grid">
            <label>
              {copy.doctorName} <span aria-hidden="true">*</span>
              <input
                name="doctorName"
                value={recordValues.doctorName}
                onChange={updateRecordField}
                maxLength={120}
                required
              />
            </label>
            <label>
              {copy.tubeColour} <span aria-hidden="true">*</span>
              <input
                name="tubeColour"
                list={`tube-colours-${cowId}`}
                value={recordValues.tubeColour}
                onChange={updateRecordField}
                maxLength={60}
                autoComplete="off"
                required
              />
              <datalist id={`tube-colours-${cowId}`}>
                {mappings.map((mapping) => (
                  <option key={mapping.id} value={mapping.tubeColour} />
                ))}
              </datalist>
            </label>
            <label>
              {copy.breed} <span aria-hidden="true">*</span>
              <input
                name="breed"
                value={recordValues.breed}
                onChange={updateRecordField}
                maxLength={100}
                readOnly={Boolean(findMapping(recordValues.tubeColour))}
                required
              />
              {findMapping(recordValues.tubeColour) ? (
                <small>
                  {copy.mappedBreed}:{" "}
                  {findMapping(recordValues.tubeColour).breed}
                </small>
              ) : (
                <small>{copy.manualBreed}</small>
              )}
            </label>
            <label>
              {copy.date} <span aria-hidden="true">*</span>
              <input
                name="inseminationDate"
                type="date"
                value={recordValues.inseminationDate}
                onChange={updateRecordField}
                required
              />
            </label>
            <label>
              {copy.attempt} <span aria-hidden="true">*</span>
              <select
                name="attemptNumber"
                value={recordValues.attemptNumber}
                onChange={updateRecordField}
                required
              >
                {copy.attempts.slice(1).map((attempt, index) => (
                  <option key={attempt} value={index + 1}>
                    {attempt}
                  </option>
                ))}
              </select>
            </label>
            <label className="insemination-notes">
              {copy.notes}
              <textarea
                name="notes"
                value={recordValues.notes}
                onChange={updateRecordField}
                maxLength={1000}
                rows={3}
              />
            </label>
          </div>
          <div className="insemination-form-actions">
            <button
              className="primary-button"
              type="submit"
              disabled={isSavingRecord}
            >
              {isSavingRecord
                ? copy.savingRecord
                : editingRecordId
                  ? copy.updateRecord
                  : copy.saveRecord}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setIsRecordFormOpen(false);
                setRecordError("");
              }}
            >
              {copy.cancel}
            </button>
          </div>
        </form>
      )}

      {isMappingsOpen && (
        <div className="mapping-panel">
          <h3>{copy.mappingTitle}</h3>
          <p>{copy.mappingDescription}</p>
          {mappingSuccess && (
            <div className="form-success" role="status">
              {mappingSuccess}
            </div>
          )}
          {mappingError && (
            <div className="form-alert" role="alert">
              {mappingError}
              {!isSavingMapping && (
                <button
                  className="text-button"
                  type="button"
                  onClick={loadMappings}
                >
                  {copy.retry}
                </button>
              )}
            </div>
          )}
          <form className="mapping-form" onSubmit={handleMappingSubmit}>
            <label>
              {copy.mappingColour} <span aria-hidden="true">*</span>
              <input
                value={mappingValues.tubeColour}
                onChange={(event) =>
                  setMappingValues((current) => ({
                    ...current,
                    tubeColour: event.target.value,
                  }))
                }
                maxLength={60}
                required
              />
            </label>
            <label>
              {copy.mappingBreed} <span aria-hidden="true">*</span>
              <input
                value={mappingValues.breed}
                onChange={(event) =>
                  setMappingValues((current) => ({
                    ...current,
                    breed: event.target.value,
                  }))
                }
                maxLength={100}
                required
              />
            </label>
            <div className="insemination-form-actions">
              <button
                className="primary-button"
                type="submit"
                disabled={isSavingMapping}
              >
                {editingMappingId ? copy.updateMapping : copy.addMapping}
              </button>
              {editingMappingId && (
                <button
                  className="secondary-button"
                  type="button"
                  onClick={resetMappingForm}
                >
                  {copy.cancel}
                </button>
              )}
            </div>
          </form>
          {loadingMappings ? (
            <p className="state-inline" role="status">
              {copy.loadingMappings}
            </p>
          ) : mappings.length === 0 ? (
            <p className="state-inline">{copy.noMappings}</p>
          ) : (
            <ul className="mapping-list">
              {mappings.map((mapping) => (
                <li key={mapping.id}>
                  <span>
                    <strong>{mapping.tubeColour}</strong>
                    <span aria-hidden="true"> → </span>
                    {mapping.breed}
                  </span>
                  <div className="record-actions">
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => openEditMappingForm(mapping)}
                    >
                      {copy.edit}
                    </button>
                    <button
                      className="text-button danger-text"
                      type="button"
                      onClick={() => handleMappingDelete(mapping)}
                    >
                      {copy.delete}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loadingRecords ? (
        <div className="state-panel" role="status">
          {copy.loading}
        </div>
      ) : recordError && records.length === 0 ? null : sortedRecords.length === 0 ? (
        <div className="state-panel">{copy.noRecords}</div>
      ) : (
        <div className="insemination-record-list">
          {sortedRecords.map((record) => (
            <article className="insemination-record" key={record.id}>
              <div className="insemination-record-content">
                <h3>{formatDate(record.inseminationDate)}</h3>
                <dl>
                  <div>
                    <dt>{copy.doctor}</dt>
                    <dd>{record.doctorName}</dd>
                  </div>
                  <div>
                    <dt>{copy.colour}</dt>
                    <dd>{record.tubeColour}</dd>
                  </div>
                  <div>
                    <dt>{copy.breed}</dt>
                    <dd>{record.breed}</dd>
                  </div>
                  <div>
                    <dt>{copy.attempt}</dt>
                    <dd>{copy.attempts[record.attemptNumber]}</dd>
                  </div>
                  {record.notes && (
                    <div className="record-notes">
                      <dt>{copy.notes}</dt>
                      <dd>{record.notes}</dd>
                    </div>
                  )}
                </dl>
              </div>
              <div className="record-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => openEditRecordForm(record)}
                >
                  {copy.edit}
                </button>
                <button
                  className="danger-button"
                  type="button"
                  onClick={() => handleRecordDelete(record)}
                >
                  {copy.delete}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
