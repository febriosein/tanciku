import React from 'react';

// Tombol berbasis primitif .ui-btn di global.css
const VARIANT_CLASS = {
  primary: 'ui-btn--primary',
  secondary: 'ui-btn--secondary',
  ghost: 'ui-btn--ghost',
  tonal: 'ui-btn--tonal',
  danger: 'ui-btn--danger-ghost',
  income: 'ui-btn--primary',
};

const SIZE_CLASS = { sm: 'ui-btn--sm', md: '', lg: 'ui-btn--lg' };

const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  onClick,
  type = 'button',
  disabled = false,
  fullWidth = false,
  className = '',
  ...props
}) => {
  const classes = [
    'ui-btn',
    VARIANT_CLASS[variant] || VARIANT_CLASS.primary,
    SIZE_CLASS[size] || '',
    fullWidth ? 'ui-btn--block' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled} {...props}>
      {Icon && <Icon size={16} />}
      {children && <span>{children}</span>}
      {IconRight && <IconRight size={16} />}
    </button>
  );
};

export default Button;
