/**
 * Search and filter controls for the item listings.
 *
 * The filter values are owned by the page (and mirrored into the URL), so a
 * filtered view can be linked and reloaded.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Field } from './Feedback.jsx';
import { ITEM_STATUS_OPTIONS } from './Badges.jsx';
import {
  getCurrentPosition,
  formatCoordinate,
  geolocationErrorMessage,
} from '../utils/geolocation.js';

const LOCATION_FILTER_KEYS = ['latitude', 'longitude', 'radiusMeters'];
const DEFAULT_RADIUS_METERS = '1500';

/**
 * @param {{
 *   categories: {categoryId: number, name: string}[],
 *   value: Record<string, string>,
 *   onChange: (patch: Record<string, string>) => void,
 *   onReset: () => void,
 *   busy?: boolean
 * }} props
 */
export function ItemFilters({ categories, value, onChange, onReset, busy = false }) {
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState(null);
  const locationRequest = useRef(0);

  useEffect(() => {
    return () => {
      locationRequest.current += 1;
    };
  }, []);

  const clearLocationMessage = () => setLocationMessage(null);

  const set = (key) => (event) => {
    onChange({ [key]: event.target.value });
    if (LOCATION_FILTER_KEYS.includes(key)) clearLocationMessage();
  };

  const handleReset = () => {
    locationRequest.current += 1;
    setLocating(false);
    setLocationMessage(null);
    onReset();
  };

  const handleUseCurrentLocation = () => {
    const requestId = ++locationRequest.current;
    setLocating(true);
    setLocationMessage(null);
    getCurrentPosition()
      .then((coords) => {
        if (locationRequest.current !== requestId) return;
        setLocating(false);
        const latitude = formatCoordinate(coords.latitude);
        const longitude = formatCoordinate(coords.longitude);
        const hadRadius = Boolean(value.radiusMeters);
        const radiusMeters = hadRadius ? value.radiusMeters : DEFAULT_RADIUS_METERS;
        onChange({ latitude, longitude, radiusMeters });
        setLocationMessage({
          type: 'success',
          text: `Using your current location (${latitude}, ${longitude})${
            hadRadius ? '' : ` · search radius set to ${DEFAULT_RADIUS_METERS} m`
          }.`,
        });
      })
      .catch((caught) => {
        if (locationRequest.current !== requestId) return;
        setLocating(false);
        setLocationMessage({ type: 'error', text: geolocationErrorMessage(caught) });
      });
  };

  return (
    <form
      className="filters"
      onSubmit={(event) => event.preventDefault()}
      aria-label="Search and filter reports"
      role="search"
    >
      <Field id="filter-q" label="Keyword">
        <input
          id="filter-q"
          type="search"
          value={value.q ?? ''}
          onChange={set('q')}
          placeholder="e.g. iPhone, umbrella, keys"
          autoComplete="off"
        />
      </Field>

      <Field id="filter-type" label="Report type">
        <select id="filter-type" value={value.type ?? ''} onChange={set('type')}>
          <option value="">Lost reports</option>
          <option value="lost">Lost only</option>
        </select>
      </Field>
      <p className="field-hint filters__note">
        Found reports are private. They appear only in <Link to="/matches">your matches</Link> when one fits a lost
        report you posted.
      </p>

      <Field id="filter-category" label="Category">
        <select id="filter-category" value={value.categoryId ?? ''} onChange={set('categoryId')}>
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.categoryId} value={category.categoryId}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>

      <Field id="filter-status" label="Status">
        <select id="filter-status" value={value.status ?? ''} onChange={set('status')}>
          <option value="">Any status</option>
          {ITEM_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field id="filter-colour" label="Colour">
        <input id="filter-colour" type="text" value={value.colour ?? ''} onChange={set('colour')} placeholder="e.g. black" />
      </Field>

      <Field id="filter-sort" label="Sort by">
        <select id="filter-sort" value={value.sort ?? 'recent'} onChange={set('sort')}>
          <option value="recent">Most recently reported</option>
          <option value="event_time">Event date</option>
          <option value="relevance">Best keyword match</option>
          <option value="distance">Distance from me</option>
        </select>
      </Field>

      <fieldset className="filters__location">
        <legend>Location filter (optional)</legend>
        <p className="filters__hint">
          Search around your current location, or enter latitude and longitude manually. Both coordinates are needed to
          search within a radius.
        </p>
        <div className="filters__row">
          <Field id="filter-latitude" label="Latitude">
            <input
              id="filter-latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              value={value.latitude ?? ''}
              onChange={set('latitude')}
              placeholder="e.g. 28.6139"
            />
          </Field>
          <Field id="filter-longitude" label="Longitude">
            <input
              id="filter-longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              value={value.longitude ?? ''}
              onChange={set('longitude')}
              placeholder="e.g. 77.2090"
            />
          </Field>
          <Field id="filter-radius" label="Radius (metres)">
            <input
              id="filter-radius"
              type="number"
              min="1"
              max="200000"
              step="1"
              value={value.radiusMeters ?? ''}
              onChange={set('radiusMeters')}
              placeholder={DEFAULT_RADIUS_METERS}
            />
          </Field>
        </div>
        <div className="location-picker__actions">
          <button
            type="button"
            className="button button--secondary button--small"
            onClick={handleUseCurrentLocation}
            disabled={locating || busy}
          >
            {locating ? (
              <>
                <span className="location-picker__spinner" aria-hidden="true" />
                Detecting location…
              </>
            ) : (
              'Use current location'
            )}
          </button>
        </div>
        {locating ? (
          <p className="location-picker__status location-picker__status--info" role="status">
            Detecting your current location…
          </p>
        ) : null}
        {locationMessage ? (
          <p
            className={`location-picker__status location-picker__status--${locationMessage.type}`}
            role={locationMessage.type === 'error' ? 'alert' : 'status'}
          >
            {locationMessage.text}
          </p>
        ) : null}
      </fieldset>

      <div className="filters__actions">
        <button type="button" className="button button--secondary" onClick={handleReset} disabled={busy}>
          Clear filters
        </button>
        {busy ? <span className="filters__busy" role="status">Searching…</span> : null}
      </div>
    </form>
  );
}

export default ItemFilters;
