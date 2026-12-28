import { FilterIcon, SearchIcon } from '../icons'

export function DestinationSearchBar({
  value,
  onChange,
  onFilterClick,
  onActivate,
  placeholder = 'Search Destinations Package...',
}) {
  return (
    <div className="dw-adv-search">
      <label className="dw-adv-search__field">
        <span className="dw-adv-search__icon" aria-hidden="true">
          <SearchIcon size={18} />
        </span>
        <input
          type="search"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          onFocus={() => onActivate?.()}
          onClick={() => onActivate?.()}
          placeholder={placeholder}
          aria-label={placeholder}
          readOnly={Boolean(onActivate)}
        />
        <button
          type="button"
          className="dw-adv-search__filter"
          aria-label="Open filters"
          onClick={(event) => {
            event.preventDefault()
            onActivate?.()
            onFilterClick?.()
          }}
        >
          <FilterIcon size={16} />
        </button>
      </label>
    </div>
  )
}
