import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "../context/language-context.js";
import { cowApi } from "../services/api.js";
import { getIndiaDateKey } from "../utils/milk.js";

const EMPTY_FORM = {
  name: "",
  breed: "",
  dateOfBirth: "",
  ageAtRegistration: "",
  ownershipType: "Own Born",
  purchasePrice: "",
  purchaseDate: "",
  previousCalfCount: "0",
};

function validateForm(values, photo, copy) {
  const errors = {};

  if (!values.name.trim()) {
    errors.name = copy.nameRequired;
  }

  if (!values.breed.trim()) {
    errors.breed = copy.breedRequired;
  }

  if (!values.dateOfBirth && values.ageAtRegistration === "") {
    errors.ageAtRegistration = copy.ageRequired;
  }

  if (
    values.ageAtRegistration !== "" &&
    (!Number.isFinite(Number(values.ageAtRegistration)) ||
      Number(values.ageAtRegistration) < 0)
  ) {
    errors.ageAtRegistration = copy.ageInvalid;
  }

  if (
    values.ownershipType === "Purchased" &&
    (values.purchasePrice === "" ||
      !Number.isFinite(Number(values.purchasePrice)) ||
      Number(values.purchasePrice) < 0)
  ) {
    errors.purchasePrice = copy.purchasePriceInvalid;
  }

  if (
    values.ownershipType === "Purchased" &&
    !values.purchaseDate
  ) {
    errors.purchaseDate = copy.purchaseDateInvalid;
  }

  if (
    values.previousCalfCount === "" ||
    !Number.isInteger(Number(values.previousCalfCount)) ||
    Number(values.previousCalfCount) < 0
  ) {
    errors.previousCalfCount = copy.previousCalfCountInvalid;
  }

  if (photo) {
    if (!["image/jpeg", "image/png"].includes(photo.type)) {
      errors.photo = copy.photoTypeError;
    } else if (photo.size > 5 * 1024 * 1024) {
      errors.photo = copy.photoSizeError;
    }
  }

  return errors;
}

export default function CowForm({ cow, onSaved }) {
  const { t } = useLanguage();
  const copy = t.cowForm;
  const [values, setValues] = useState(EMPTY_FORM);
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(cow?.photoUrl ?? "");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (cow) {
      setValues({
        name: cow.name ?? "",
        breed: cow.breed ?? "",
        dateOfBirth: cow.dateOfBirth?.slice(0, 10) ?? "",
        ageAtRegistration: cow.ageAtRegistration ?? "",
        ownershipType: cow.ownershipType ?? "Own Born",
        purchasePrice: cow.purchasePrice ?? "",
        purchaseDate: cow.purchaseDate?.slice(0, 10) ?? "",
        previousCalfCount: cow.previousCalfCount ?? 0,
      });
      setPreviewUrl(cow.photoUrl ?? "");
    }
  }, [cow]);

  useEffect(() => {
    if (!photo) {
      return undefined;
    }

    const objectUrl = URL.createObjectURL(photo);
    setPreviewUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  const isPurchased = values.ownershipType === "Purchased";
  const today = useMemo(() => getIndiaDateKey(), []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handlePhotoChange = (event) => {
    const selectedPhoto = event.target.files?.[0] ?? null;
    setPhoto(selectedPhoto);
    setErrors((current) => ({ ...current, photo: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateForm(values, photo, copy);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setServerError("");
      return;
    }

    setIsSubmitting(true);
    setServerError("");

    try {
      const savedCow = cow
        ? await cowApi.update(cow.id, values, photo)
        : await cowApi.create(values, photo);
      onSaved(savedCow);
    } catch (error) {
      setServerError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="cow-form" onSubmit={handleSubmit} noValidate>
      {serverError && (
        <div className="form-alert" role="alert">
          {serverError}
        </div>
      )}

      <div className="photo-field">
        <label htmlFor="photo-gallery">{copy.photo}</label>
        {previewUrl && (
          <img
            className="photo-preview"
            src={previewUrl}
            alt={t.cowManagement.photoPreview}
          />
        )}
        <div className="photo-picker-actions">
          <label className="photo-picker-button" htmlFor="photo-gallery">
            {copy.chooseGallery}
          </label>
          <label className="photo-picker-button" htmlFor="photo-camera">
            {copy.takePhoto}
          </label>
          <input
            id="photo-gallery"
            className="visually-hidden"
            name="photo"
            type="file"
            accept="image/jpeg,image/png"
            onChange={handlePhotoChange}
          />
          <input
            id="photo-camera"
            className="visually-hidden"
            name="photo"
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            onChange={handlePhotoChange}
          />
        </div>
        <small>{copy.photoHelp}</small>
        {errors.photo && <span className="field-error">{errors.photo}</span>}
      </div>

      <div className="form-grid">
        <label>
          {copy.cowName} <span aria-hidden="true">*</span>
          <input
            name="name"
            value={values.name}
            onChange={updateField}
            maxLength={100}
            autoComplete="off"
          />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </label>

        <label>
          {copy.breed} <span aria-hidden="true">*</span>
          <input
            name="breed"
            value={values.breed}
            onChange={updateField}
            maxLength={100}
            autoComplete="off"
          />
          {errors.breed && <span className="field-error">{errors.breed}</span>}
        </label>

        <label>
          {copy.dateOfBirth}
          <input
            name="dateOfBirth"
            type="date"
            max={today}
            value={values.dateOfBirth}
            onChange={updateField}
          />
        </label>

        <label>
          {copy.ageAtRegistration}
          <input
            name="ageAtRegistration"
            type="number"
            min="0"
            step="0.1"
            value={values.ageAtRegistration}
            onChange={updateField}
            disabled={Boolean(values.dateOfBirth)}
          />
          <small>{copy.ageHint}</small>
          {errors.ageAtRegistration && (
            <span className="field-error">{errors.ageAtRegistration}</span>
          )}
        </label>

        <fieldset>
          <legend>
            {copy.ownershipType} <span aria-hidden="true">*</span>
          </legend>
          <div className="radio-group">
            {[
              { value: "Own Born", label: copy.ownBorn },
              { value: "Purchased", label: copy.purchased },
            ].map((option) => (
              <label key={option.value}>
                <input
                  name="ownershipType"
                  type="radio"
                  value={option.value}
                  checked={values.ownershipType === option.value}
                  onChange={updateField}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        {isPurchased && (
          <>
            <label>
              {copy.purchasePrice} <span aria-hidden="true">*</span>
              <input
                name="purchasePrice"
                type="number"
                min="0"
                step="0.01"
                value={values.purchasePrice}
                onChange={updateField}
              />
              {errors.purchasePrice && (
                <span className="field-error">{errors.purchasePrice}</span>
              )}
            </label>
            <label>
              {copy.purchaseDate} <span aria-hidden="true">*</span>
              <input
                name="purchaseDate"
                type="date"
                value={values.purchaseDate}
                onChange={updateField}
                required
              />
              {errors.purchaseDate && (
                <span className="field-error">{errors.purchaseDate}</span>
              )}
            </label>
            <p className="form-hint">{copy.autoPurchaseExpense}</p>
          </>
        )}
        {!isPurchased && (
          <p className="form-hint">{copy.ownBornNoPurchaseExpense}</p>
        )}

        <label>
          {copy.previousCalfCount}
          <input
            name="previousCalfCount"
            type="number"
            min="0"
            step="1"
            value={values.previousCalfCount}
            onChange={updateField}
          />
          {errors.previousCalfCount && (
            <span className="field-error">{errors.previousCalfCount}</span>
          )}
        </label>
      </div>

      <button className="primary-button" type="submit" disabled={isSubmitting}>
        {isSubmitting
          ? copy.saving
          : cow
            ? copy.saveChanges
            : copy.registerCow}
      </button>
    </form>
  );
}
