import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Header } from '../components/Header'
import { InlineSpinner, isLiveSlotLoading } from '../components/InlineSpinner'
import { FareClassPanel } from '../components/FareClassPanel'
import { ChevronIcon, ClockIcon, CashBillIcon, ModeIcon, OnlinePayIcon, PinIcon, MetroGlyph, BusGlyph, WalkIcon } from '../components/icons'
import {
  LAST_MILE_MODE_DEFAULT,
  LAST_MILE_PROVIDERS,
  coerceEnabledProviderId,
  findLastMileVehicle,
  formatVehicleEta,
  formatVehicleFare,
  getLastMileMode,
  getLastMileProvider,
  getFirstCategorySlots,
  isPayAtPickupVehicle,
  isProviderDisabledForMode,
  isProviderEnabled,
  onlineFareInrFromVehicle,
  providerDisabledReason,
} from '../constants/lastMile'
import { metroLineFromRouteId } from '../constants/metroLines'
import { LAST_MILE_OPTIONS } from '../constants/journey'
import { busRouteLabel } from '../lib/busRoute'
import { getOlaRideEstimateForJourneyCached } from '../api/ola'
import { searchRefexForJourney } from '../api/refex'
import { buildOrderPayload, createOrderAndInitiatePg } from '../api/orders'
import { formatMetroStationName } from '../api/journey'
import { useAppNavigate } from '../hooks/useAppNavigate'
import { useJourneyOptionById, useSelectJourney } from '../hooks/useJourneyOptions'
import { withAppContext } from '../lib/appContext'
import { useOlaUserAccessToken } from '../hooks/useOlaUserToken'
import { ensureOlaToken } from '../lib/olaLink'
import { peekOlaOauthResume, takeOlaOauthResume } from '../lib/olaOauth'
import {
  applyFareSelectionsToJourney,
  buildInitialFareSelections,
  cheapestFareOptionId,
  formatSegmentFareRange,
} from '../lib/fareClasses'
import { tripToSearch } from '../lib/tripQuery'
import { showAlertAtom } from '../store/alert'
import { journeyOptionsAtom, lastMileSelectionAtom, orderAtom, showCabAtom, tripAtom, userAtom } from '../store/journey'
import olaLogo from '../assets/brands/ola.png'
import rapidoLogo from '../assets/brands/rapido.png'
import refexLogo from '../assets/brands/refex.png'
import './JourneyDetailPage.css'

const BRAND_LOGO = {
  ola: olaLogo,
  rapido: rapidoLogo,
  refex: refexLogo,
}

function BrandLogo({ id, name, className = '' }) {
  const src = BRAND_LOGO[id]
  const classes = `mt-brand mt-brand--${id} ${className}`.trim()
  if (!src) return <span className={classes}>{name}</span>
  return <img className={classes} src={src} alt={name} draggable={false} />
}

function displayStationName(name, mode) {
  if (mode !== 'metro') return name
  return formatMetroStationName(name)
}

function vehicleMetaParts(vehicle) {
  const eta = vehicle?.timeDisplay || formatVehicleEta(vehicle)
  const fare = formatVehicleFare(vehicle) || null
  return { eta, fare, peak: Boolean(vehicle?.peak) }
}

function VehicleSlotMeta({ label, eta, fare, peak }) {
  const parts = []
  if (eta) {
    parts.push(
      <span key="eta" className="mt-provider-options__eta">
        {eta}
      </span>,
    )
  }
  if (label) {
    parts.push(
      <span key="label" className="mt-provider-options__label">
        {label}
      </span>,
    )
  }
  if (fare) {
    parts.push(
      <span key="fare" className="mt-provider-options__fare">
        {fare}
      </span>,
    )
  }
  if (peak) {
    parts.push(
      <span key="peak" className="mt-provider-options__peak">
        Peak
      </span>,
    )
  }

  return (
    <span className="mt-provider-options__meta">
      {parts.map((part, index) => (
        <span key={part.key} className="mt-provider-options__meta-item">
          {index > 0 ? (
            <span className="mt-provider-options__dot" aria-hidden="true">
              •
            </span>
          ) : null}
          {part}
        </span>
      ))}
    </span>
  )
}

function VehicleCheckBadge() {
  return (
    <span className="mt-provider-options__check" aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
        <path
          d="M2 5.2 4.1 7.2 8 2.8"
          stroke="#fff"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

function resolveLastMileSelection(params, stored) {
  const journeyId = Number(params.get('id'))
  const rawProviderId = params.get('provider') || stored?.providerId || null
  const providerId = coerceEnabledProviderId(rawProviderId, { fallback: null })
  const needRide = Boolean(
    stored?.needRide || providerId || params.get('provider') || params.get('mode'),
  )
  const modeId =
    params.get('mode') ||
    (needRide ? stored?.modeId : null) ||
    null
  const vehicleId = providerId
    ? params.get('vehicle') || stored?.vehicleId || null
    : null

  if (
    providerId &&
    stored &&
    Number(stored.journeyId) === journeyId &&
    stored.providerId === providerId
  ) {
    if ((stored.vehicleId || null) === (vehicleId || null)) {
      return {
        journeyId,
        needRide: true,
        providerId: stored.providerId,
        providerName: stored.providerName,
        modeId: stored.modeId,
        modeLabel: stored.modeLabel,
        vehicleId: stored.vehicleId,
        vehicleLabel: stored.vehicleLabel,
        fareInr: stored.fareInr,
      }
    }
  }

  if (!providerId && !needRide) {
    return {
      journeyId,
      needRide: false,
      providerId: null,
      providerName: null,
      modeId: null,
      modeLabel: null,
      vehicleId: null,
      vehicleLabel: null,
      fareInr: null,
    }
  }

  const provider = getLastMileProvider(providerId)
  const mode = getLastMileMode(modeId)
  const vehicle = findLastMileVehicle(providerId, vehicleId)

  return {
    journeyId,
    needRide: true,
    providerId,
    providerName: provider?.name || providerId,
    modeId: vehicle?.mode || modeId,
    modeLabel: getLastMileMode(vehicle?.mode || modeId)?.label || mode?.label || null,
    vehicleId,
    vehicleLabel: vehicle?.label || null,
    fareInr: vehicle?.fareInr ?? null,
  }
}

function showsProviderGrid(needRide, providerId) {
  if (!needRide || !providerId) return true
  return false
}

function buildLastMilePayload(journeyId, { providerId, vehicle, needRide = false, modeId = null }) {
  const wantsRide = Boolean(needRide || providerId || vehicle)
  const provider = getLastMileProvider(providerId)
  const isSummary = Boolean(vehicle?.isModeSummary)
  const resolvedModeId = vehicle?.mode || modeId || null
  const mode = getLastMileMode(resolvedModeId)
  return {
    journeyId,
    needRide: wantsRide,
    providerId: wantsRide ? providerId || null : null,
    providerName: wantsRide ? provider?.name || providerId || null : null,
    modeId: wantsRide ? resolvedModeId : null,
    modeLabel: wantsRide ? mode?.label || null : null,
    // Mode summaries are not a concrete category — Cab page lists categories.
    vehicleId: wantsRide && vehicle && !isSummary ? vehicle.id : null,
    vehicleLabel: wantsRide
      ? isSummary
        ? vehicle.modeLabel || mode?.label || vehicle.label || null
        : vehicle?.label || null
      : null,
    fareInr: wantsRide ? vehicle?.fareInr ?? null : null,
    fareMaxInr: wantsRide ? vehicle?.fareMaxInr ?? null : null,
    fareDisplay: wantsRide ? vehicle?.fareDisplay || null : null,
    fareId: wantsRide && !isSummary ? vehicle?.fareId || null : null,
    categoryId: wantsRide && !isSummary ? vehicle?.categoryId || null : null,
    pickupMode: wantsRide && !isSummary ? vehicle?.pickupMode || null : null,
    payAtPickup: wantsRide ? Boolean(vehicle?.payAtPickup || providerId === 'ola') : false,
    refexSearchId: wantsRide && !isSummary ? vehicle?.searchId || null : null,
  }
}

function metroLineTitle(line) {
  if (!line?.id) return null
  return `${line.id} line metro`
}

function LegModeCapsule({ segment, line }) {
  const isBus = segment.mode === 'bus'
  const label = isBus ? segment.title || 'TGSRTC' : 'Metro'
  const capsuleStyle =
    !isBus && line?.hex ? { background: line.hex } : undefined
  const Glyph = isBus ? BusGlyph : MetroGlyph

  return (
    <div className={`mt-capsule is-${segment.mode}`} style={capsuleStyle}>
      <Glyph size={13} className="mt-capsule__icon" />
      <span className="mt-capsule__label">{label}</span>
    </div>
  )
}

function LegCard({
  segment,
  fareSelections,
  fareExpanded,
  onToggleFarePanel,
  onSelectFare,
  busLegCount = 1,
}) {
  const title = segment.title || segment.detailTitle
  const isBus = segment.mode === 'bus'
  const hasFareOptions = isBus && segment.fareOptions?.length > 0
  const selectedFareId =
    fareSelections?.[segment.id] ||
    cheapestFareOptionId(segment.fareOptions) ||
    segment.fareOptions?.[0]?.id
  const line =
    segment.mode === 'metro'
      ? metroLineFromRouteId(segment.routeId || segment.routeShortName || title)
      : null
  const lineTitle = isBus ? busRouteLabel(segment) : metroLineTitle(line)
  const busFareRange = isBus ? formatSegmentFareRange(segment) : null
  const metroFare =
    !isBus && segment.fareInr != null ? `₹${segment.fareInr}` : null
  const fareText = isBus ? busFareRange : metroFare
  const markerStyle = line
    ? { background: line.hex }
    : segment.mode === 'bus'
      ? { background: 'var(--mt-bus)' }
      : { background: 'var(--mt-metro)' }
  const railStyle = line
    ? { background: `color-mix(in srgb, ${line.hex} 35%, #d5dae2)` }
    : undefined
  const fareColorStyle = line?.hex
    ? { color: line.hex }
    : isBus
      ? { color: 'var(--mt-bus)' }
      : undefined
  const cardStyle = isBus
    ? undefined
    : line?.hex
      ? {
        borderColor: line.hex,
        ['--leg-accent']: line.hex,
      }
      : undefined

  return (
    <article className={`mt-leg is-${segment.mode}`} style={cardStyle}>
      <div className="mt-leg__head">
        <LegModeCapsule segment={segment} line={line} />
        {lineTitle ? (
          <span className="mt-leg__line-name" style={fareColorStyle}>
            {lineTitle}
          </span>
        ) : (
          <span className="mt-leg__head-spacer" aria-hidden="true" />
        )}
        <div className="mt-leg__fare-wrap">
          {fareText ? (
            <span className="mt-leg__fare" style={fareColorStyle}>
              {fareText}
            </span>
          ) : null}
          {hasFareOptions ? (
            <button
              type="button"
              className={`mt-fare-toggle is-bus${fareExpanded ? ' is-open' : ''}`}
              aria-expanded={fareExpanded}
              aria-label={fareExpanded ? 'Hide fare classes' : 'Show fare classes'}
              onClick={() => onToggleFarePanel?.(segment.id)}
            >
              {fareExpanded ? '−' : '+'}
            </button>
          ) : null}
        </div>
      </div>

      {hasFareOptions && fareExpanded ? (
        <FareClassPanel
          className={`mt-transit-fare__panel ${busLegCount >= 2 ? 'is-legs-2' : 'is-legs-1'}`}
          groupId={segment.id}
          segmentId={segment.id}
          options={segment.fareOptions}
          selectedId={selectedFareId}
          side="end"
          ariaLabel={`${title} fare classes`}
          onSelect={(optionId) => onSelectFare?.(segment.id, optionId)}
        />
      ) : null}

      <div className="mt-leg__body">
        <div className="mt-leg__duration">
          <ClockIcon className="mt-leg__clock" />
          <span>{segment.durationMin} Min</span>
        </div>

        {segment.from && segment.to ? (
          <div className="mt-leg__stops">
            <div className="mt-leg__stop mt-leg__stop--from">
              <div className="mt-leg__icon-col" aria-hidden="true">
                <span className="mt-stop__dot" style={markerStyle} />
                <span className="mt-stop__line" style={railStyle} />
              </div>
              <div className="mt-leg__stop-text">
                <span>{displayStationName(segment.from, segment.mode)}</span>
                <small>Boarding</small>
              </div>
            </div>
            <div className="mt-leg__stop mt-leg__stop--to">
              <div className="mt-leg__icon-col" aria-hidden="true">
                <span className="mt-stop__sq" style={markerStyle} />
              </div>
              <div className="mt-leg__stop-text">
                <span>{displayStationName(segment.to, segment.mode)}</span>
                <small>Alighting</small>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  )
}

function WalkCard({ from, to, durationMin, distanceM }) {
  const distancePart = distanceM != null ? ` (${distanceM} m)` : ''
  return (
    <article className="mt-walk-card">
      <WalkIcon size={32} className="mt-walk-card__icon" />
      <div className="mt-walk-card__copy">
        <strong>
          Walk {durationMin || 0} Min{distancePart}
        </strong>
        {from && to ? (
          <p>
            from {from} to {to}
          </p>
        ) : null}
      </div>
    </article>
  )
}

function detailBlocks(journey) {
  const blocks = []
  const segments = journey.segments || []

  segments.forEach((segment, index) => {
    if (segment.mode === 'interchange') {
      blocks.push({
        type: 'walk',
        id: segment.id,
        from: segment.from,
        to: segment.to,
        durationMin: segment.durationMin || 5,
        distanceM: segment.distanceM ?? null,
      })
      return
    }

    if (segment.mode === 'walk') {
      blocks.push({
        type: 'walk',
        id: segment.id,
        from: segment.from,
        to: segment.to,
        durationMin: segment.durationMin,
        distanceM: segment.distanceM ?? null,
      })
      return
    }

    const prev = segments[index - 1]
    if (
      prev &&
      (prev.mode === 'metro' || prev.mode === 'bus') &&
      (segment.mode === 'metro' || segment.mode === 'bus') &&
      prev.mode !== segment.mode
    ) {
      blocks.push({
        type: 'walk',
        id: `walk-${prev.id}-${segment.id}`,
        from: prev.to,
        to: segment.from,
        durationMin: 5,
        distanceM: 400,
      })
    }

    blocks.push({ type: 'leg', id: segment.id, segment })
  })

  return blocks
}

function formatAccessKm(distanceM) {
  const meters = Number(distanceM)
  if (!Number.isFinite(meters) || meters <= 0) return null
  const km = Math.round(meters / 100) / 10
  return km > 0 ? `${km} KM` : null
}

function firstTransitHop(segments = []) {
  return segments.find((segment) => segment.mode === 'metro' || segment.mode === 'bus') || null
}

function transitAccentHex(segment) {
  if (!segment) return null
  if (segment.mode === 'bus') return null
  if (segment.mode === 'metro') {
    return metroLineFromRouteId(segment.routeId || segment.routeShortName)?.hex || null
  }
  return null
}

/** Dashed connector from distance down toward first transit leg. */
/** Journey-detail first-mile connector (same arrow checked or unchecked). */
function AccessArrow({ checked }) {
  // End tangent stays (16, 48) ≈ (14, 42) so the filled tip still sits on the stroke.
  return (
    <svg
      className={`mt-pickup__arrow${checked ? ' checked' : ''}`}
      width="32"
      height="40"
      viewBox="0 0 32 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M13 1C5 12 5 25 14 34"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeDasharray="2.5 2.5"
      />
      <path
        d="M16.85 37.5 10.05 34.0 17.2 31.8Z"
        fill="currentColor"
      />
    </svg>
  )
}

/**
 * First-mile box — same language as journey SRP:
 * pin + from place, then km + checkbox + Cab/Auto hints, then operators or mode cards.
 */
function PickupServiceCard({
  journey,
  trip,
  showCab = false,
  needRide,
  modeId,
  providerId,
  selectedVehicleId,
  slots,
  status,
  error,
  showProviders,
  onToggleNeedRide,
  onSelectVehicle,
  onSelectProvider,
  onCheckOthers,
}) {
  const visibleSlots = slots.filter(Boolean)
  const showVehicleSlots = Boolean(needRide && providerId && !showProviders)
  const slotLoading = isLiveSlotLoading(status)
  const fromPlaceLabel = trip?.fromPlace || journey?.access?.fromLabel || 'Current location'
  const accessKmLabel = formatAccessKm(journey?.access?.distanceM)
  const firstHop = firstTransitHop(journey?.segments)
  const rideTarget = firstHop?.mode === 'bus' ? 'bus stand' : 'metro station'
  const accessLineHex = transitAccentHex(firstHop)
  const accessAccent =
    firstHop?.mode === 'bus' ? 'var(--mt-bus)' : accessLineHex || 'var(--mt-navy)'

  const rideModes = (journey?.lastMileOptions?.length ? journey.lastMileOptions : LAST_MILE_OPTIONS).filter(
    (item) => item.id === 'cab' || item.id === 'auto',
  )

  let providerEmptyMessage = 'No options for this mode.'
  if (providerId === 'refex') {
    if (status === 'error') providerEmptyMessage = error || 'Refex search failed.'
    else providerEmptyMessage = 'No Refex cars for this trip.'
  } else if (providerId === 'ola') {
    if (status === 'error') providerEmptyMessage = error || 'Could not load Ola estimates.'
    else providerEmptyMessage = 'No Ola rides available near this pickup.'
  }

  return (
    <article
      className={`mt-pickup${needRide ? ' is-need-ride' : ''}${showVehicleSlots ? ' is-options-open' : ''}`}
      style={{ '--mt-access-accent': accessAccent }}
    >
      <div className="mt-pickup__from">
        <div className="mt-pickup__pin-col">
          <PinIcon size={16} className="mt-pickup__pin" />
          <AccessArrow checked={showVehicleSlots} />
        </div>
        <span className="mt-pickup__place">{fromPlaceLabel}</span>
      </div>

      <div className="mt-pickup__ride-row">
        {accessKmLabel ? (
          <span className="mt-pickup__km">{accessKmLabel}</span>
        ) : (
          <span className="mt-pickup__km is-empty" aria-hidden="true" />
        )}
        {showCab ? (
          <>
            <label className="mt-pickup__check">
              <span className="mt-pickup__check-input">
                <input type="checkbox" checked={needRide} onChange={onToggleNeedRide} />
              </span>
              <span>need ride to {rideTarget}</span>
            </label>
            <div className="mt-pickup__mode-hints" aria-hidden="true">
              {rideModes.map((mode) => (
                <span key={mode.id} className="mt-pickup__mode-hint">
                  <ModeIcon
                    mode={mode.mode || mode.id}
                    size={16}
                    color="#6b7280"
                    className="mt-pickup__mode-icon"
                  />
                  {mode.label}
                </span>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {showCab ? (showVehicleSlots ? (
        <div className="mt-pickup__options">
          <div
            className="mt-provider-options"
            role="region"
            aria-label={`${providerId} ride options`}
          >
            {!visibleSlots.length ? (
              slotLoading ? (
                <InlineSpinner label="Loading ride options" />
              ) : (
                <p className="mt-provider-options__empty">{providerEmptyMessage}</p>
              )
            ) : (
              visibleSlots.map((vehicle) => {
                const active = selectedVehicleId === vehicle.id
                const { eta, fare, peak } = vehicleMetaParts(vehicle)

                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    aria-pressed={active}
                    className={`mt-provider-options__cell${active ? ' is-selected' : ''}${vehicle.unavailable ? ' is-unavailable' : ''}`}
                    onClick={() => onSelectVehicle(vehicle)}
                    disabled={vehicle.unavailable || undefined}
                  >
                    {active ? <VehicleCheckBadge /> : null}
                    <div className="mt-provider-options__row">
                      <BrandLogo id={providerId} name={providerId} />
                      <ModeIcon
                        mode={vehicle.mode}
                        size={16}
                        className="mt-provider-options__mode-icon"
                      />
                    </div>
                    <VehicleSlotMeta eta={eta} fare={fare} peak={peak} />
                  </button>
                )
              })
            )}
          </div>
          <button type="button" className="mt-pickup__more" onClick={onCheckOthers}>
            Check Others
          </button>
        </div>
      ) : (
        <div className="mt-pickup__providers" role="list" aria-label="Ride providers">
          {LAST_MILE_PROVIDERS.map((provider) => {
            const disabled = !isProviderEnabled(provider.id)
            const active = needRide && providerId === provider.id
            return (
              <button
                key={provider.id}
                type="button"
                role="listitem"
                disabled={disabled}
                aria-disabled={disabled || undefined}
                title={providerDisabledReason(provider.id, modeId)}
                className={`mt-pickup__provider${active ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
                onClick={() => onSelectProvider(provider.id)}
              >
                <BrandLogo id={provider.id} name={provider.name} />
              </button>
            )
          })}
        </div>
      )) : null}
    </article>
  )
}

function JourneyDetailView({
  journey,
  trip,
  showCab = false,
  lastMile,
  needRide,
  modeId,
  slots,
  slotStatus,
  slotError,
  selectedVehicleId,
  showProviders,
  onlineFareInr,
  cashFareDisplay,
  cashRideLabel,
  confirmLoading,
  confirmError,
  fareSelections,
  collapsedFareSegments,
  onToggleFarePanel,
  onSelectFare,
  onBack,
  onConfirm,
  onToggleNeedRide,
  onCheckOthers,
  onSelectProvider,
  onSelectVehicle,
}) {
  const blocks = useMemo(() => detailBlocks(journey), [journey])
  const busLegCount = useMemo(
    () => (journey?.segments || []).filter((segment) => segment.mode === 'bus').length,
    [journey],
  )

  return (
    <section className="mt-details-page">
      <Header title="Journey Detail" onBack={onBack} />
      <div className="mt-details-page__scroll">
        <div className="mt-details-page__body">
          {journey.notSuggested && journey.note ? (
            <p className="mt-details-page__hint">{journey.note}</p>
          ) : null}
          <PickupServiceCard
            journey={journey}
            trip={trip}
            showCab={showCab}
            needRide={needRide}
            modeId={modeId}
            providerId={lastMile.providerId}
            selectedVehicleId={selectedVehicleId}
            slots={slots}
            status={slotStatus}
            error={slotError}
            showProviders={showProviders}
            onToggleNeedRide={onToggleNeedRide}
            onSelectVehicle={onSelectVehicle}
            onSelectProvider={onSelectProvider}
            onCheckOthers={onCheckOthers}
          />

          {blocks.map((block) =>
            block.type === 'walk' ? (
              <WalkCard
                key={block.id}
                from={block.from}
                to={block.to}
                durationMin={block.durationMin}
                distanceM={block.distanceM}
              />
            ) : (
              <LegCard
                key={block.id}
                segment={block.segment}
                fareSelections={fareSelections}
                fareExpanded={!collapsedFareSegments.has(block.segment.id)}
                onToggleFarePanel={onToggleFarePanel}
                onSelectFare={onSelectFare}
                busLegCount={busLegCount}
              />
            ),
          )}
        </div>
      </div>

      <div className="mt-details-page__panel">
        <div className="mt-pay-stack">
          {cashFareDisplay ? (
            <div className="mt-pay mt-pay--cash">
              <CashBillIcon size={28} />
              <span>Cash{cashRideLabel ? ` · ${cashRideLabel}` : ''}</span>
              <strong>{cashFareDisplay}</strong>
            </div>
          ) : null}
          <div className="mt-pay mt-pay--online">
            <OnlinePayIcon size={28} />
            <span>Online</span>
            <strong>₹{onlineFareInr}</strong>
            <ChevronIcon size={18} className="mt-pay__chevron" />
          </div>
        </div>
        <button
          type="button"
          className="mt-details-page__cta"
          onClick={onConfirm}
          disabled={confirmLoading}
        >
          {confirmLoading ? 'Creating order…' : 'Confirm'}
        </button>
        {confirmError ? <p className="mt-details-page__confirm-error">{confirmError}</p> : null}
      </div>
    </section>
  )
}

/**
 * /journey-detail?id=1&provider=rapido&mode=cab&vehicle=rapido_cab_economy
 */
export function JourneyDetailPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useAppNavigate()
  const trip = useAtomValue(tripAtom)
  const user = useAtomValue(userAtom)
  const showCab = useAtomValue(showCabAtom)
  const olaToken = useOlaUserAccessToken()
  const [storedLastMile, setLastMileSelection] = useAtom(lastMileSelectionAtom)
  const setOrder = useSetAtom(orderAtom)
  const setJourneyOptions = useSetAtom(journeyOptionsAtom)
  const showAlert = useSetAtom(showAlertAtom)
  const selectJourney = useSelectJourney()
  const id = params.get('id')
  const journey = useJourneyOptionById(id)

  const initialLastMile = useMemo(
    () => resolveLastMileSelection(params, storedLastMile),
    [params, storedLastMile],
  )

  const [providerId, setProviderId] = useState(initialLastMile.providerId)
  const [selectedVehicleId, setSelectedVehicleId] = useState(initialLastMile.vehicleId)
  const [modeId, setModeId] = useState(
    () => initialLastMile.modeId || LAST_MILE_MODE_DEFAULT,
  )
  const [needRide, setNeedRide] = useState(() =>
    Boolean(initialLastMile.needRide || initialLastMile.providerId),
  )
  const [showProviders, setShowProviders] = useState(() =>
    showsProviderGrid(
      Boolean(initialLastMile.needRide || initialLastMile.providerId),
      initialLastMile.providerId,
    ),
  )
  const [refexVehicles, setRefexVehicles] = useState([])
  const [olaVehicles, setOlaVehicles] = useState([])
  const [slotStatus, setSlotStatus] = useState(() =>
    initialLastMile.providerId === 'ola' || initialLastMile.providerId === 'refex'
      ? 'loading'
      : 'idle',
  )
  const [slotError, setSlotError] = useState('')
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [fareSelections, setFareSelections] = useState({})
  const [collapsedFareSegments, setCollapsedFareSegments] = useState(() => new Set())
  const olaLinkingRef = useRef(false)

  useEffect(() => {
    if (!journey) return
    setFareSelections(journey.fareSelections ?? buildInitialFareSelections(journey.segments))
    setCollapsedFareSegments(new Set())
  }, [journey?.id])

  const journeyWithFares = useMemo(
    () => (journey ? applyFareSelectionsToJourney(journey, fareSelections) : null),
    [fareSelections, journey],
  )

  useEffect(() => {
    setProviderId(initialLastMile.providerId)
    setSelectedVehicleId(initialLastMile.vehicleId)
    setModeId(initialLastMile.modeId || LAST_MILE_MODE_DEFAULT)
    setNeedRide(Boolean(initialLastMile.needRide || initialLastMile.providerId))
    setShowProviders(
      showsProviderGrid(
        Boolean(initialLastMile.needRide || initialLastMile.providerId),
        initialLastMile.providerId,
      ),
    )
  }, [
    initialLastMile.providerId,
    initialLastMile.vehicleId,
    initialLastMile.modeId,
    initialLastMile.needRide,
    journey?.id,
  ])

  useEffect(() => {
    const resume = peekOlaOauthResume()
    if (resume?.kind !== 'detail') return
    takeOlaOauthResume()
    if (resume.providerId !== 'ola') return
    setNeedRide(true)
    setProviderId('ola')
    setSelectedVehicleId(null)
    setShowProviders(false)
    setSlotStatus('loading')
  }, [])

  useEffect(() => {
    if (!needRide || providerId !== 'refex') {
      return undefined
    }

    const controller = new AbortController()
    setSlotStatus('loading')
    setSlotError('')

    searchRefexForJourney({ journey, trip, serviceId: 'pickup' }, { signal: controller.signal })
      .then((result) => {
        setRefexVehicles(result.vehicles)
        setSlotStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setRefexVehicles([])
        setSlotStatus('error')
        setSlotError(error.message || 'Refex search failed')
      })

    return () => controller.abort()
  }, [needRide, providerId, journey, trip])

  useEffect(() => {
    if (!needRide || providerId !== 'ola' || !isProviderEnabled('ola') || !olaToken) {
      return undefined
    }

    const controller = new AbortController()
    setOlaVehicles([])
    setSlotStatus('loading')
    setSlotError('')

    getOlaRideEstimateForJourneyCached({
      journey,
      trip,
      serviceId: 'pickup',
      accessToken: olaToken,
      signal: controller.signal,
      refresh: true,
    })
      .then((result) => {
        if (controller.signal.aborted) return
        setOlaVehicles(result.vehicles)
        setSlotStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setOlaVehicles([])
        setSlotStatus('error')
        setSlotError(error.message || 'Could not load Ola estimates.')
      })

    return () => controller.abort()
  }, [needRide, providerId, journey, trip, olaToken])

  const liveVehicles =
    providerId === 'refex' ? refexVehicles : providerId === 'ola' ? olaVehicles : undefined

  const slots = useMemo(() => {
    if (!needRide || !providerId) return []
    return getFirstCategorySlots(providerId, liveVehicles)
  }, [needRide, providerId, liveVehicles])

  const prevAvailableCountRef = useRef(0)

  useEffect(() => {
    if (!needRide || !providerId || showProviders) {
      prevAvailableCountRef.current = 0
      return
    }
    const available = slots.filter((vehicle) => vehicle && !vehicle.unavailable)
    const count = available.length
    const becameSingle = prevAvailableCountRef.current !== 1 && count === 1
    prevAvailableCountRef.current = count
    if (!becameSingle) return
    const only = available[0]
    setSelectedVehicleId(only.id)
    if (only.mode) setModeId(only.mode)
  }, [needRide, providerId, slots, showProviders])

  const selectedVehicle = useMemo(
    () => (needRide ? slots.find((vehicle) => vehicle?.id === selectedVehicleId) || null : null),
    [needRide, slots, selectedVehicleId],
  )

  const lastMile = useMemo(
    () =>
      buildLastMilePayload(Number(id), {
        providerId: needRide ? providerId : null,
        vehicle: selectedVehicle,
        needRide,
        modeId,
      }),
    [id, needRide, providerId, selectedVehicle, modeId],
  )

  const onlineFareInr = useMemo(() => {
    const transit =
      Number(journeyWithFares?.payment?.amountInr) ||
      Number(journeyWithFares?.totalFareInr) ||
      0
    const ride = onlineFareInrFromVehicle(selectedVehicle)
    return Math.round(transit + ride)
  }, [journeyWithFares, selectedVehicle])

  const cashFareDisplay = useMemo(() => {
    if (!selectedVehicle || !isPayAtPickupVehicle(selectedVehicle)) return null
    return formatVehicleFare(selectedVehicle) || null
  }, [selectedVehicle])

  const cashRideLabel = useMemo(() => {
    if (!selectedVehicle || !isPayAtPickupVehicle(selectedVehicle)) return null
    return (
      selectedVehicle.modeLabel ||
      getLastMileMode(selectedVehicle.mode)?.label ||
      selectedVehicle.label ||
      selectedVehicle.providerId ||
      'Ride'
    )
  }, [selectedVehicle])

  function persistFareSelections(nextSelections) {
    if (!journey) return
    setFareSelections(nextSelections)
    setJourneyOptions((prev) => {
      const current = prev.find((item) => item.id === journey.id) || journey
      const enriched = applyFareSelectionsToJourney(current, nextSelections)
      selectJourney(enriched)
      return prev.map((item) => (item.id === enriched.id ? enriched : item))
    })
  }

  function handleSelectFare(segmentId, optionId) {
    persistFareSelections({
      ...fareSelections,
      [segmentId]: optionId,
    })
  }

  function handleToggleFarePanel(segmentId) {
    setCollapsedFareSegments((prev) => {
      const next = new Set(prev)
      if (next.has(segmentId)) next.delete(segmentId)
      else next.add(segmentId)
      return next
    })
  }

  if (!journey || !journeyWithFares) {
    const fallback = trip ? `/journey${tripToSearch(trip)}` : '/journey'
    return <Navigate to={withAppContext(fallback)} replace />
  }

  function syncSelection(nextProviderId, nextVehicle, nextModeId, rideOn = needRide) {
    const payload = buildLastMilePayload(journey.id, {
      providerId: rideOn ? nextProviderId : null,
      vehicle: rideOn ? nextVehicle : null,
      needRide: rideOn,
      modeId: rideOn ? nextModeId || nextVehicle?.mode || modeId : null,
    })
    setLastMileSelection(payload)

    const next = new URLSearchParams({ id: String(journey.id) })
    if (payload.providerId) next.set('provider', payload.providerId)
    if (payload.modeId) next.set('mode', payload.modeId)
    if (payload.vehicleId) next.set('vehicle', payload.vehicleId)
    setParams(next, { replace: true })
  }

  function handleSelectVehicle(vehicle) {
    const nextId = selectedVehicleId === vehicle.id ? null : vehicle.id
    const nextVehicle = nextId ? vehicle : null
    setSelectedVehicleId(nextId)
    if (nextVehicle?.mode) setModeId(nextVehicle.mode)
    syncSelection(providerId, nextVehicle, nextVehicle?.mode || modeId, true)
  }

  function handleToggleNeedRide(event) {
    const checked = event.target.checked
    setNeedRide(checked)
    if (!checked) {
      // Keep filters/aggregators visible but reset any selection.
      setProviderId(null)
      setSelectedVehicleId(null)
      setShowProviders(true)
      syncSelection(null, null, modeId, false)
      return
    }
    setShowProviders(true)
    syncSelection(null, null, modeId, true)
  }

  function handleCheckOthers() {
    setShowProviders(true)
  }

  async function handleSelectProvider(nextProviderId) {
    if (!isProviderEnabled(nextProviderId)) return
    const nextMode = isProviderDisabledForMode(nextProviderId, modeId)
      ? LAST_MILE_MODE_DEFAULT
      : modeId
    setNeedRide(true)
    setProviderId(nextProviderId)
    setSelectedVehicleId(null)
    setModeId(nextMode)
    setShowProviders(false)
    setSlotError('')
    setSlotStatus(nextProviderId === 'ola' || nextProviderId === 'refex' ? 'loading' : 'idle')
    syncSelection(nextProviderId, null, nextMode, true)
    if (nextProviderId === 'ola' && !olaToken) {
      setSlotStatus('idle')
      if (olaLinkingRef.current) return
      olaLinkingRef.current = true
      try {
        const result = await ensureOlaToken({
          extraParams: { provider: 'ola' },
          resume: { kind: 'detail', journeyId: journey.id, providerId: 'ola' },
        })
        if (result?.source === 'missing_mobile') {
          showAlert({ msg: 'Mobile number is mandatory to connect Ola.', error: true })
        }
      } finally {
        olaLinkingRef.current = false
      }
    }
  }

  function cabPath(serviceId = 'pickup') {
    const next = new URLSearchParams({
      id: String(journey.id),
      service: serviceId,
    })
    if (lastMile.providerId) next.set('provider', lastMile.providerId)
    if (lastMile.modeId || modeId) next.set('mode', lastMile.modeId || modeId)
    if (lastMile.vehicleId) next.set('vehicle', lastMile.vehicleId)
    return `/cab?${next.toString()}`
  }

  function paymentPath() {
    return `/payment?id=${String(journey.id)}`
  }

  async function handleConfirm() {
    if (confirmLoading) return

    // Need ride: provider is required, vehicle category is not (Ola picks ride on /cab).
    if (needRide && !isProviderEnabled(providerId)) {
      showAlert({
        msg: 'Please select a cab provider to continue.',
        error: true,
      })
      return
    }

    selectJourney(journeyWithFares)

    if (needRide) {
      setLastMileSelection(lastMile)
      navigate(cabPath('pickup'), { replace: true })
      return
    }

    setConfirmError('')
    setConfirmLoading(true)

    try {
      const payload = await buildOrderPayload({
        journey: journeyWithFares,
        trip,
        lastMile,
        selectedVehicle,
        user,
      })
      const order = await createOrderAndInitiatePg(payload, { journeyId: journeyWithFares.id })
      setOrder(order)
      navigate(paymentPath(), { replace: true })
    } catch (error) {
      if (error?.name === 'AbortError') return
      if (import.meta.env.DEV && error?.body) {
        console.error('[orders] create failed', error.status, error.body)
      }
      setConfirmError(error?.message || 'Could not create order or start payment')
    } finally {
      setConfirmLoading(false)
    }
  }

  function backToJourney() {
    setLastMileSelection(lastMile)
    navigate(trip ? `/journey${tripToSearch(trip)}` : '/journey')
  }

  return (
    <JourneyDetailView
      journey={journeyWithFares}
      trip={trip}
      showCab={showCab}
      lastMile={lastMile}
      needRide={needRide}
      modeId={modeId}
      slots={slots}
      slotStatus={slotStatus}
      slotError={slotError}
      selectedVehicleId={selectedVehicleId}
      showProviders={showProviders}
      onlineFareInr={onlineFareInr}
      cashFareDisplay={cashFareDisplay}
      cashRideLabel={cashRideLabel}
      confirmLoading={confirmLoading}
      confirmError={confirmError}
      fareSelections={fareSelections}
      collapsedFareSegments={collapsedFareSegments}
      onToggleFarePanel={handleToggleFarePanel}
      onSelectFare={handleSelectFare}
      onBack={backToJourney}
      onConfirm={handleConfirm}
      onToggleNeedRide={handleToggleNeedRide}
      onCheckOthers={handleCheckOthers}
      onSelectProvider={handleSelectProvider}
      onSelectVehicle={handleSelectVehicle}
    />
  )
}
