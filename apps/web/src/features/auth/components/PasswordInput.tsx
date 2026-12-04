import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input, type BaseFieldProps } from '@/components/ui/forms';

/** Password field with a show/hide toggle. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & BaseFieldProps>(function PasswordInput(props, ref) {
  const { t } = useTranslation('auth');
  const [show, setShow] = useState(false);
  return (
    <Input
      ref={ref} {...props} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false}
      rightSlot={(
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? t('admin.hidePassword') : t('admin.showPassword')}
          className="grid h-10 w-10 place-items-center rounded-theme-xs text-muted hover:text-ink">
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      )}
    />
  );
});
