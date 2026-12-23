export function CategoryFilter({ categories = [], selected = 'all', onSelect }) {
  return (
    <div className="dw-adv-cats" role="tablist" aria-label="Destination facilities">
      {categories.map((item) => {
        const isSelected = selected === item.id
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className={`dw-adv-cats__chip${isSelected ? ' is-selected' : ''}`}
            onClick={() => onSelect?.(item.id)}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
