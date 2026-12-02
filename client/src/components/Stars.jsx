export default function Stars({ value }) {
  const n = Math.round(Number(value) || 0);
  return (
    <span className="stars-static" aria-label={`${n} out of 5 stars`}>
      {'★'.repeat(n)}
      <span className="empty">{'★'.repeat(5 - n)}</span>
    </span>
  );
}
