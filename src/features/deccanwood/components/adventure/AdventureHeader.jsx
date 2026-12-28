import { AppLogo, BackIcon } from '../../../../components/icons'
import deccanLogo from '../../../../assets/deccanwood/deccan-logo.png'
import { DestinationSearchBar } from './DestinationSearchBar'

export function AdventureHeader({
  heroImage,
  query,
  onQueryChange,
  onFilterClick,
  onSearchActivate,
  onBack,
}) {
  return (
    <header className="dw-adv-hero">
      {heroImage ? (
        <img className="dw-adv-hero__image" src={heroImage} alt="" draggable={false} />
      ) : null}
      <div className="dw-adv-hero__shade" />

      <div className="dw-adv-hero__inner">
        <div className="dw-adv-hero__top">
          <button type="button" className="dw-adv-hero__back" onClick={onBack} aria-label="Go back">
            <BackIcon size={22} />
          </button>

          <div className="dw-adv-hero__brands" aria-label="MeeTicket Deccan Woods">
            <AppLogo width={40} height={40} className="dw-adv-hero__logo" />
            <span className="dw-adv-hero__brand-divider" aria-hidden="true" />
            <img
              src={deccanLogo}
              alt="Deccan Woods and Trails"
              className="dw-adv-hero__deccan-logo"
              draggable={false}
            />
          </div>

          <span className="dw-adv-hero__top-spacer" aria-hidden="true" />
        </div>

        <h1 className="dw-adv-hero__title">
          Let&apos;s plan your
          <br />
          adventure
        </h1>

        <DestinationSearchBar
          value={query}
          onChange={onQueryChange}
          onFilterClick={onFilterClick}
          onActivate={onSearchActivate}
        />
      </div>
    </header>
  )
}
