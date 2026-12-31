/**
 * Report a lost or found item (FR-06, FR-07, FR-09, FR-10).
 *
 * One component serves both modes: the only differences are the labels, the hint
 * text and the reportType value sent to the API. The private verification hint is
 * explicitly described as access-restricted so users understand who can see it.
 */
import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { itemsApi } from '../api/endpoints.js';
import { Field, ErrorMessage, SuccessMessage, Loading } from '../components/Feedback.jsx';
import {
  getCurrentPosition,
  formatAccuracy,
  geolocationErrorMessage,
} from '../utils/geolocation.js';

const COPY = {
  lost: {
    heading: 'Report a lost item',
    intro: 'Describe what you lost and where you last had it. We will suggest possible found reports.',
    titlePlaceholder: 'e.g. Lost black iPhone with a cracked screen',
    descriptionHint: 'Include distinguishing details such as marks, stickers, engravings or contents.',
    dateLabel: 'When did you lose it?',
    locationLabel: 'Where did you last have it?',
    hintLabel: 'Private detail only the owner would know (optional)',
    hintHelp:
      'Used to verify ownership if someone finds your item. It is never shown in public listings, and only you and administrators can read it.',
    hintPlaceholder: 'e.g. a cat sticker on the back and a crack in the top-left corner',
    locationPrompt:
      'Only use your current location if you are at the place where you lost the item. Leaving coordinates blank skips distance comparison.',
    locationConfirmed: 'Make sure this is where the item was lost.',
  },
  found: {
    heading: 'Report a found item',
    intro: 'Describe what you found and where. We will look for matching lost reports and can notify the owner.',
    titlePlaceholder: 'e.g. Found a black phone on a library bench',
    descriptionHint: 'Describe the item as you found it, without listing private details in the public description.',
    dateLabel: 'When did you find it?',
    locationLabel: 'Where did you find it?',
    hintLabel: 'Private verification detail (optional, but recommended)',
    hintHelp:
      'Recorded so you (and administrators) can check that a claimant really owns the item. It is never included in public listing responses.',
    hintPlaceholder: 'e.g. lock screen photo of a golden retriever',
    locationPrompt:
      'Only use your current location if you are at the place where you found the item. Leaving coordinates blank skips distance comparison.',
    locationConfirmed: 'Make sure this is where the item was found.',
  },
};

function toLocalDateTimeInput(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ReportItemPage() {
  const { mode } = useParams();
  const reportType = mode === 'found' ? 'found' : 'lost';
  const copy = COPY[reportType];

  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState(null);
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    categoryId: '',
    colour: '',
    brand: '',
    eventTime: toLocalDateTimeInput(new Date()),
    locationName: '',
    latitude: '',
    longitude: '',
    verificationHint: '',
  }));
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imageMessage, setImageMessage] = useState(null);
  const [locationStatus, setLocationStatus] = useState('idle');
  const [locationMessage, setLocationMessage] = useState(null);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [showManualCoordinates, setShowManualCoordinates] = useState(false);
  const locationRequest = useRef(0);

  // Switching between /report/lost and /report/found reuses this component, so
  // discard any status text that belongs to the previous form (and ignore any
  // geolocation response that arrives after the switch or after unmount).
  useEffect(() => {
    locationRequest.current += 1;
    setLocationStatus('idle');
    setLocationMessage(null);
    setLocationAccuracy(null);
    setShowManualCoordinates(false);
    return () => {
      locationRequest.current += 1;
    };
  }, [reportType]);

  useEffect(() => {
    let cancelled = false;
    itemsApi
      .categories()
      .then(({ data }) => {
        if (!cancelled) setCategories(data);
      })
      .catch((caught) => {
        if (!cancelled) setCategoriesError(caught);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (key) => (event) => setForm((previous) => ({ ...previous, [key]: event.target.value }));

  const setCoordinate = (key) => (event) => {
    const { value } = event.target;
    setForm((previous) => ({ ...previous, [key]: value }));
    // A manual edit means the coordinates are no longer the GPS-detected pair.
    if (locationStatus === 'success') {
      setLocationStatus('idle');
      setLocationAccuracy(null);
      setLocationMessage(null);
    }
  };

  const handleUseCurrentLocation = () => {
    const requestId = ++locationRequest.current;
    setLocationStatus('locating');
    setLocationMessage(null);
    setLocationAccuracy(null);
    getCurrentPosition()
      .then((coords) => {
        if (locationRequest.current !== requestId) return;
        setForm((previous) => ({
          ...previous,
          latitude: coords.latitude.toFixed(6),
          longitude: coords.longitude.toFixed(6),
        }));
        setLocationAccuracy(coords.accuracy);
        setLocationStatus('success');
        setShowManualCoordinates(false);
      })
      .catch((caught) => {
        if (locationRequest.current !== requestId) return;
        setLocationStatus('error');
        setLocationMessage(geolocationErrorMessage(caught));
        // Make the manual fallback visible immediately when GPS fails.
        setShowManualCoordinates(true);
      });
  };

  const handleClearLocation = () => {
    locationRequest.current += 1;
    setForm((previous) => ({ ...previous, latitude: '', longitude: '' }));
    setLocationStatus('idle');
    setLocationMessage(null);
    setLocationAccuracy(null);
  };

  const fieldErrors = error?.fieldErrors ?? {};
  const hasLocationValue = form.latitude !== '' || form.longitude !== '';
  const manualCoordinatesVisible = showManualCoordinates || locationStatus === 'error';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setImageMessage(null);

    const eventDate = new Date(form.eventTime);
    if (Number.isNaN(eventDate.getTime())) {
      setError({
        message: 'Enter a valid date and time.',
        fieldErrors: { eventTime: 'Enter a valid date and time.' },
      });
      return;
    }

    // The API requires latitude and longitude together; omit both when blank.
    const latitudeValue = form.latitude.trim();
    const longitudeValue = form.longitude.trim();
    const hasLatitude = latitudeValue !== '';
    const hasLongitude = longitudeValue !== '';
    if (hasLatitude !== hasLongitude) {
      setShowManualCoordinates(true);
      setError({
        message: 'Provide both latitude and longitude, or leave both empty to skip distance comparison.',
        fieldErrors: hasLatitude
          ? { longitude: 'Enter a longitude to go with the latitude.' }
          : { latitude: 'Enter a latitude to go with the longitude.' },
      });
      return;
    }
    const hasCoordinates = hasLatitude && hasLongitude;
    if (hasCoordinates) {
      const latitudeNumber = Number(latitudeValue);
      const longitudeNumber = Number(longitudeValue);
      const latitudeValid = Number.isFinite(latitudeNumber) && latitudeNumber >= -90 && latitudeNumber <= 90;
      const longitudeValid = Number.isFinite(longitudeNumber) && longitudeNumber >= -180 && longitudeNumber <= 180;
      if (!latitudeValid || !longitudeValid) {
        setShowManualCoordinates(true);
        setError({
          message: 'Enter valid coordinates, or leave both empty to skip distance comparison.',
          fieldErrors: {
            ...(latitudeValid ? {} : { latitude: 'Latitude must be between -90 and 90.' }),
            ...(longitudeValid ? {} : { longitude: 'Longitude must be between -180 and 180.' }),
          },
        });
        return;
      }
    }

    setSubmitting(true);

    const payload = {
      reportType,
      categoryId: Number(form.categoryId),
      title: form.title.trim(),
      description: form.description.trim(),
      colour: form.colour.trim() || null,
      brand: form.brand.trim() || null,
      eventTime: eventDate.toISOString(),
      locationName: form.locationName.trim() || null,
      latitude: hasCoordinates ? Number(latitudeValue) : null,
      longitude: hasCoordinates ? Number(longitudeValue) : null,
      verificationHint: form.verificationHint.trim() || null,
    };

    try {
      const { data } = await itemsApi.create(payload);
      setCreated(data);

      // The report exists at this point; an image failure must not look like a
      // failed report creation.
      if (imageFile) {
        try {
          await itemsApi.uploadImage(data.itemId, imageFile);
          setImageMessage({ ok: true, text: 'The photo was uploaded.' });
        } catch (caught) {
          setImageMessage({ ok: false, text: `The report was saved, but the photo failed: ${caught.message}` });
        }
      }
    } catch (caught) {
      setError(caught);
    } finally {
      setSubmitting(false);
    }
  };

  if (created) {
    return (
      <div className="page page--narrow">
        <div className="card">
          <h1>Report submitted</h1>
          <SuccessMessage>
            Your {reportType} report <strong>{created.title}</strong> is now visible to the campus community.
          </SuccessMessage>
          {imageMessage ? (
            <p className={imageMessage.ok ? 'text-success' : 'text-error'}>{imageMessage.text}</p>
          ) : null}
          <p>
            We searched for possible matches immediately. {created.matchSummary?.matchCount ?? 0} candidate
            {created.matchSummary?.matchCount === 1 ? '' : 's'} found so far; the best score is{' '}
            {created.matchSummary?.bestScore ?? 0}%.
          </p>
          {created.privateDetails?.verificationHint ? (
            <p className="notice">
              Your private verification detail is stored and will only be visible to you and administrators.
            </p>
          ) : null}
          <div className="button-row">
            <Link className="button" to={`/items/${created.itemId}`}>
              View the report
            </Link>
            <Link className="button button--secondary" to="/matches">
              Review candidate matches
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page page--narrow">
      <header className="page__header">
        <h1>{copy.heading}</h1>
        <p>{copy.intro}</p>
        <p className="page__switch">
          Looking to report the opposite? <Link to={`/report/${reportType === 'lost' ? 'found' : 'lost'}`}>
            Report a {reportType === 'lost' ? 'found' : 'lost'} item
          </Link>
          .
        </p>
      </header>

      <ErrorMessage error={error} />
      <ErrorMessage error={categoriesError} />

      <form className="card form" onSubmit={handleSubmit} noValidate>
        {categories.length === 0 && !categoriesError ? <Loading label="Loading categories…" /> : null}

        <Field id="item-title" label="Title" required error={fieldErrors.title}>
          <input
            id="item-title"
            type="text"
            required
            minLength={3}
            maxLength={200}
            value={form.title}
            onChange={set('title')}
            placeholder={copy.titlePlaceholder}
            aria-invalid={Boolean(fieldErrors.title)}
          />
        </Field>

        <Field id="item-description" label="Description" required hint={copy.descriptionHint} error={fieldErrors.description}>
          <textarea
            id="item-description"
            required
            minLength={10}
            maxLength={5000}
            rows={5}
            value={form.description}
            onChange={set('description')}
            aria-invalid={Boolean(fieldErrors.description)}
          />
        </Field>

        <div className="form__row">
          <Field id="item-category" label="Category" required error={fieldErrors.categoryId}>
            <select
              id="item-category"
              required
              value={form.categoryId}
              onChange={set('categoryId')}
              aria-invalid={Boolean(fieldErrors.categoryId)}
            >
              <option value="">Select a category…</option>
              {categories.map((category) => (
                <option key={category.categoryId} value={category.categoryId}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          <Field id="item-event-time" label={copy.dateLabel} required error={fieldErrors.eventTime}>
            <input id="item-event-time" type="datetime-local" required value={form.eventTime} onChange={set('eventTime')} />
          </Field>
        </div>

        <div className="form__row">
          <Field id="item-colour" label="Colour" error={fieldErrors.colour}>
            <input id="item-colour" type="text" maxLength={50} value={form.colour} onChange={set('colour')} placeholder="e.g. black" />
          </Field>
          <Field id="item-brand" label="Brand" error={fieldErrors.brand}>
            <input id="item-brand" type="text" maxLength={100} value={form.brand} onChange={set('brand')} placeholder="e.g. Apple" />
          </Field>
        </div>

        <Field id="item-location-name" label={copy.locationLabel} error={fieldErrors.locationName}>
          <input
            id="item-location-name"
            type="text"
            maxLength={200}
            value={form.locationName}
            onChange={set('locationName')}
            placeholder="e.g. Main Library, Level 2"
          />
        </Field>

        <fieldset className="form__group location-picker">
          <legend>Location coordinates (optional, improves matching)</legend>
          <p className="field-hint">{copy.locationPrompt}</p>

          <div className="location-picker__actions">
            <button
              type="button"
              className="button button--secondary button--small"
              onClick={handleUseCurrentLocation}
              disabled={locationStatus === 'locating'}
            >
              {locationStatus === 'locating' ? (
                <>
                  <span className="location-picker__spinner" aria-hidden="true" />
                  Detecting location…
                </>
              ) : (
                'Use My Current Location'
              )}
            </button>
            <button
              type="button"
              className="location-picker__toggle"
              aria-expanded={manualCoordinatesVisible}
              aria-controls="item-coordinates-manual"
              onClick={() => setShowManualCoordinates((visible) => !visible)}
            >
              {manualCoordinatesVisible ? 'Hide manual coordinates' : 'Enter coordinates manually'}
            </button>
            {hasLocationValue ? (
              <button type="button" className="location-picker__clear" onClick={handleClearLocation}>
                Clear location
              </button>
            ) : null}
          </div>

          {locationStatus === 'locating' ? (
            <p className="location-picker__status location-picker__status--info" role="status">
              Detecting your current location…
            </p>
          ) : null}

          {locationStatus === 'success' ? (
            <p className="location-picker__status location-picker__status--success" role="status">
              Location detected:{' '}
              <span className="location-picker__coords">
                {form.latitude}, {form.longitude}
              </span>
              {formatAccuracy(locationAccuracy) ? ` (${formatAccuracy(locationAccuracy)} accuracy)` : ''}.{' '}
              {copy.locationConfirmed}
            </p>
          ) : null}

          {locationStatus === 'error' && locationMessage ? (
            <p className="location-picker__status location-picker__status--error" role="alert">
              {locationMessage}
            </p>
          ) : null}

          {manualCoordinatesVisible ? (
            <div id="item-coordinates-manual" className="location-picker__manual form__row">
              <Field id="item-latitude" label="Latitude" error={fieldErrors.latitude}>
                <input
                  id="item-latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={form.latitude}
                  onChange={setCoordinate('latitude')}
                  placeholder="e.g. 28.6139"
                  aria-invalid={Boolean(fieldErrors.latitude)}
                />
              </Field>
              <Field id="item-longitude" label="Longitude" error={fieldErrors.longitude}>
                <input
                  id="item-longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={form.longitude}
                  onChange={setCoordinate('longitude')}
                  placeholder="e.g. 77.2090"
                  aria-invalid={Boolean(fieldErrors.longitude)}
                />
              </Field>
            </div>
          ) : null}
        </fieldset>

        <Field id="item-verification" label={copy.hintLabel} hint={copy.hintHelp} error={fieldErrors.verificationHint}>
          <textarea
            id="item-verification"
            rows={3}
            maxLength={500}
            value={form.verificationHint}
            onChange={set('verificationHint')}
            placeholder={copy.hintPlaceholder}
          />
        </Field>

        <Field
          id="item-image"
          label="Photo (optional)"
          hint="JPEG, PNG or WebP. The file is validated by type and size on the server."
          error={fieldErrors.image}
        >
          <input
            id="item-image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
          />
        </Field>

        <button type="submit" className="button" disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit report'}
        </button>
      </form>
    </div>
  );
}

export default ReportItemPage;
