import { useState } from "react";
import type { SubmitEvent } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

export type SettingsAccessMode = "disabled" | "needs_token" | "ready";

export interface SettingsPageProps {
    mode: SettingsAccessMode;
    /** Aviso cuando se pide la clave: primera vez o porque la guardada dejó de valer. */
    notice: "required" | "expired" | null;
    hasToken: boolean;
    /** Prueba y guarda la clave. Resuelve con el mensaje de error o `null` si entró. */
    onSubmit: (candidate: string) => Promise<string | null>;
    onSignOut: () => void;
    /** Tras guardar una clave válida. */
    onSignedIn: () => void;
}

const NOTICE_TEXT = {
    required: "Esta instancia exige una clave de acceso. Pídela a quien administra el despliegue.",
    expired: "La clave de acceso ya no es válida. Introdúcela de nuevo.",
} as const;

/** Vista «Configuración» (F13-01): clave de acceso a la API. La feature no conoce rutas. */
export function SettingsPage({ mode, notice, hasToken, onSubmit, onSignOut, onSignedIn }: SettingsPageProps) {
    const [candidate, setCandidate] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSubmitting(true);
        setError(null);
        const message = await onSubmit(candidate);
        setSubmitting(false);
        if (message) {
            setError(message);
            return;
        }
        setCandidate("");
        onSignedIn();
    };

    return (
        <Container maxWidth="sm" sx={{ py: { xs: 3, md: 5 } }}>
            <Stack spacing={1} sx={{ mb: 3 }}>
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
                    Configuración
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Acceso a la API de esta instancia.
                </Typography>
            </Stack>

            <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
                {mode === "disabled" ? (
                    <Alert severity="info">El acceso con clave está desactivado en este entorno.</Alert>
                ) : (
                    <Box component="form" noValidate onSubmit={handleSubmit}>
                        <Stack spacing={2}>
                            {mode === "needs_token" && notice && (
                                <Alert severity={notice === "expired" ? "warning" : "info"}>
                                    {NOTICE_TEXT[notice]}
                                </Alert>
                            )}
                            {mode === "ready" && (
                                <Alert severity="success">
                                    Hay una clave de acceso guardada en este navegador. Puedes cambiarla o salir.
                                </Alert>
                            )}
                            <TextField
                                label="Clave de acceso"
                                type="password"
                                name="access-token"
                                autoComplete="current-password"
                                value={candidate}
                                onChange={(event) => setCandidate(event.target.value)}
                                disabled={submitting}
                                error={Boolean(error)}
                                autoFocus={mode === "needs_token"}
                                fullWidth
                            />
                            {error && (
                                <Alert severity="error" role="alert">
                                    {error}
                                </Alert>
                            )}
                            <Stack direction="row" spacing={1.5} sx={{ justifyContent: "flex-end" }}>
                                {hasToken && (
                                    <Button type="button" color="inherit" onClick={onSignOut} disabled={submitting}>
                                        Salir
                                    </Button>
                                )}
                                <Button
                                    type="submit"
                                    variant="contained"
                                    disabled={submitting || !candidate.trim()}
                                >
                                    {submitting ? "Probando…" : "Guardar y probar"}
                                </Button>
                            </Stack>
                        </Stack>
                    </Box>
                )}
            </Paper>
        </Container>
    );
}
