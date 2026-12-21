import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { t } from '@/i18n'

export interface Option<T extends string = string> {
  value: T
  label: string
}

interface Props<T extends string> {
  value: T
  onValueChange: (value: T) => void
  options: Option<T>[]
  placeholder?: string
  className?: string
  disabled?: boolean
  'aria-label'?: string
}

/** Thin wrapper over the shadcn Select for the common "pick one option" case. */
export function SimpleSelect<T extends string>({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  disabled,
  'aria-label': ariaLabel,
}: Props<T>) {
  return (
    <Select
      value={value}
      items={options.map((o) => ({ ...o, label: t(o.label) }))}
      disabled={disabled}
      onValueChange={(v) => {
        if (v !== null) onValueChange(v as T)
      }}
    >
      <SelectTrigger className={className} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder ? t(placeholder) : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {t(o.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
