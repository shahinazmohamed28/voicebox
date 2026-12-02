export default function StarRating({ label, value, onChange }) {
  return (
    <label className="field rating-row">
      <span className="lbl">{label}</span>
      <span className="star-input" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={n <= value ? 'lit' : ''}
            onClick={() => onChange(n)}
          >
            ★
          </button>
        ))}
      </span>
    </label>
  );
}
