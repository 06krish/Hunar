export default function FormFeedback({ error, info }) {
  if (!error && !info) return null;
  return <p className={`form-feedback ${error ? 'is-error' : 'is-info'}`} role={error ? 'alert' : 'status'}>{error || info}</p>;
}
