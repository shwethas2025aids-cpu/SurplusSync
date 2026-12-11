import { useId } from 'react';

/**
 * Reusable accessible form field supporting inputs, textareas, and selects.
 * Works cleanly with React Hook Form (`...register('field')`) or controlled props.
 */
export default function FormInput({
  label,
  name,
  type = 'text',
  as = 'input',
  error,
  helperText,
  required = false,
  className = '',
  children,
  ...rest
}) {
  const generatedId = useId();
  const fieldId = rest.id || name || generatedId;
  const errorId = `${fieldId}-error`;
  const helperId = `${fieldId}-helper`;

  const baseControlClass = `w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
    error
      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
      : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-100'
  } disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`;

  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label ? (
        <label htmlFor={fieldId} className="block text-sm font-medium text-slate-700">
          {label}
          {required ? <span className="ml-1 text-rose-600" aria-hidden="true">*</span> : null}
        </label>
      ) : null}

      {as === 'textarea' ? (
        <textarea
          id={fieldId}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${baseControlClass} min-h-[96px]`}
          {...rest}
        />
      ) : as === 'select' ? (
        <select
          id={fieldId}
          name={name}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={baseControlClass}
          {...rest}
        >
          {children}
        </select>
      ) : (
        <input
          id={fieldId}
          name={name}
          type={type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={baseControlClass}
          {...rest}
        />
      )}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

