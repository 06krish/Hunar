export default function SubmitButton({ loading, children, loadingLabel }) {
  return <button className="submit-button" type="submit" disabled={loading}>{loading ? loadingLabel : children}<span aria-hidden="true">→</span></button>;
}
