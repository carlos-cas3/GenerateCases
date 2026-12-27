import { useId, type ReactNode } from "react";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";

export interface PreferenceSwitchProps {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    /** Estado visible junto al interruptor. */
    stateText: { on: string; off: string };
    /** Qué controla la preferencia; se asocia al interruptor como descripción. */
    description: ReactNode;
}

/** Interruptor de una preferencia del navegador con su estado y su explicación. */
export function PreferenceSwitch({ label, checked, onChange, stateText, description }: PreferenceSwitchProps) {
    const descriptionId = useId();
    return (
        <Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1 }}>
                <FormControlLabel
                    label={label}
                    control={
                        <Switch
                            checked={checked}
                            onChange={(event) => onChange(event.target.checked)}
                            slotProps={{ input: { "aria-describedby": descriptionId } }}
                        />
                    }
                />
                <Typography variant="body2" color="text.secondary">
                    {checked ? stateText.on : stateText.off}
                </Typography>
            </Box>
            <Typography id={descriptionId} variant="body2" color="text.secondary">
                {description}
            </Typography>
        </Box>
    );
}
