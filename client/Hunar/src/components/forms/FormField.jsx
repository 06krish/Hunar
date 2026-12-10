export default function FormField({ label, id, hint, ...inputProps }) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} {...inputProps} />
      {hint && <small>{hint}</small>}
    </div>
  );
}
