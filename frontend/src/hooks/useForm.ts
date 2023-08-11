import { useState, useCallback } from 'react';

type Rules = Record<string, string>;
type Errors = Record<string, string>;

export function useForm<T extends Record<string, string>>(initialValues: T) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Errors>({});

  const onChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
  }, []);

  const validate = useCallback((rules: Rules): boolean => {
    const newErrors: Errors = {};
    for (const [field, rule] of Object.entries(rules)) {
      const parts = rule.split('|');
      for (const part of parts) {
        if (part === 'required' && !values[field]) {
          newErrors[field] = 'This field is required';
          break;
        }
        if (part === 'email' && values[field] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values[field])) {
          newErrors[field] = 'Enter a valid email';
          break;
        }
        if (part.startsWith('min:')) {
          const min = parseInt(part.split(':')[1]);
          if (values[field]?.length < min) {
            newErrors[field] = `Must be at least ${min} characters`;
            break;
          }
        }
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [values]);

  const reset = useCallback(() => {
    setValues(initialValues);
    setErrors({});
  }, [initialValues]);

  return { values, onChange, errors, validate, reset, setValues };
}
