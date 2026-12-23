import { BackIcon } from '../../../components/icons'

export function ForestAppBar({ title, onBack, right }) {
  return (
    <header className="dw-appbar">
      <button type="button" className="dw-appbar__back" onClick={onBack} aria-label="Go back">
        <BackIcon size={22} />
      </button>
      <h1 className="dw-appbar__title">{title}</h1>
      <div className="dw-appbar__right">{right || null}</div>
    </header>
  )
}
