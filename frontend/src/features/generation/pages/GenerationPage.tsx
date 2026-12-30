import { useCallback, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import { DocumentUploadCard } from '../components/DocumentUploadCard';
import { RecentExecutionsCard } from '../components/RecentExecutionsCard';
import { ReuseRequirementsDialog } from '../components/ReuseRequirementsDialog';
import { useRecentExecutions } from '../hooks/useRecentExecutions';
import { useStartGeneration } from '../hooks/useStartGeneration';
import { isActiveStatus } from '../services/generationMappers';

const RECENT_EXECUTIONS_LIMIT = 4;

export interface GenerationPageProps {
  /** Abre la vista de seguimiento de una generación (la app decide la ruta). */
  onOpenExecution: (executionId: string) => void;
}

/**
 * «Nueva generación»: SOLO la carga del documento y las ejecuciones recientes.
 * El seguimiento del pipeline vive en su propia vista (`ExecutionPage`).
 */
export function GenerationPage({ onOpenExecution }: GenerationPageProps) {
  const [file, setFile] = useState<File | null>(null);
  const [semanticGrouping, setSemanticGrouping] = useState(true);

  const {
    executions: recentExecutions,
    isLoading: isLoadingRecent,
    error: recentError,
    reload: reloadRecent,
  } = useRecentExecutions(RECENT_EXECUTIONS_LIMIT);

  // Al crearse la generación no se navega: se recargan las recientes y la fila nueva es la señal.
  // Se recuerda la lista previa para no permitir otro envío hasta que llegue la actualizada.
  const [outdatedRecent, setOutdatedRecent] = useState<typeof recentExecutions>();
  // También tras cancelar cuando la generación ya existía (d-02, rama 3): no se sigue, solo se
  // recargan las recientes para que la fila aparezca.
  const refreshRecent = useCallback(() => {
    setOutdatedRecent(recentExecutions);
    reloadRecent();
  }, [recentExecutions, reloadRecent]);
  const isRefreshingRecent = outdatedRecent === recentExecutions && !recentError;
  const generation = useStartGeneration(refreshRecent, refreshRecent);

  // Una sola generación a la vez (regla de interfaz, no garantía del backend): se deduce de las
  // recientes, que se refrescan solas mientras alguna siga activa.
  const runningExecution = recentExecutions.find((execution) => isActiveStatus(execution.status));
  const submitDisabledReason = runningExecution
    ? `Hay una generación en curso («${runningExecution.documentName}»). Podrás iniciar otra cuando termine.`
    : undefined;

  const handleSubmit = async () => {
    if (!file) return;
    await generation.start({ file, semanticGrouping });
  };

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 } }}>
      <Box component="header" sx={{ mb: 3 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          Generación de casos de prueba
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gap: { xs: 2, md: 3 },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 7fr) minmax(0, 5fr)' },
          alignItems: 'start',
        }}
      >
        <DocumentUploadCard
          file={file}
          onFileChange={setFile}
          semanticGrouping={semanticGrouping}
          onSemanticGroupingChange={setSemanticGrouping}
          onSubmit={handleSubmit}
          phase={generation.phase}
          onCancel={generation.cancel}
          submitDisabled={!!runningExecution || isRefreshingRecent}
          submitDisabledReason={submitDisabledReason}
          errorMessage={generation.error}
        />
        <RecentExecutionsCard
          executions={recentExecutions}
          maxItems={RECENT_EXECUTIONS_LIMIT}
          isLoading={isLoadingRecent}
          errorMessage={recentError}
          onRetry={reloadRecent}
          onViewDetails={onOpenExecution}
        />
      </Box>

      <ReuseRequirementsDialog
        open={generation.reuseOffer !== null}
        offer={generation.reuseOffer}
        onAccept={generation.acceptReuse}
        onReject={generation.rejectReuse}
        onCancel={generation.cancelReuse}
      />

      {generation.notice && (
        <Snackbar
          open
          autoHideDuration={8000}
          onClose={(_, reason) => reason !== 'clickaway' && generation.dismissNotice()}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert
            severity={generation.notice.severity}
            variant="filled"
            onClose={generation.dismissNotice}
          >
            {generation.notice.message}
          </Alert>
        </Snackbar>
      )}
    </Container>
  );
}
