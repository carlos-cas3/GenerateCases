interface SegmentedProps<T extends string> {
    label: string;
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}

/** Selector de una opción entre pocas. */
export function Segmented<T extends string>({ label, options, value, onChange }: Readonly<SegmentedProps<T>>) {
    return (
        <span className="cv-segmented" role="group" aria-label={label}>
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </button>
            ))}
        </span>
    );
}
