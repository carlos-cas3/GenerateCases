import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent, ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { SxProps, Theme } from '@mui/material/styles';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
// Import directo (no del barrel): esta tarjeta va en la carga inicial y el barrel arrastraría a ella
// la vista Documentos completa (misma razón que en `GenerationRoute.tsx`).
import { LocalFilePreviewDialog } from '@/features/documents/components/LocalFilePreviewDialog';
import { BaseCard } from '@/shared/components/BaseCard';
import { formatFileSize } from '@/shared/utils/formatFileSize';
import type { StartPhase } from '../hooks/useStartGeneration';

const ACCEPTED_EXTENSIONS = ['pdf', 'docx', 'txt'] as const;
const DEFAULT_MAX_SIZE_MB = 20;

const PHASE_LABELS: Partial<Record<StartPhase, string>> = {
  checking: 'Comprobando documento…',
  awaiting_reuse: 'Esperando decisión…',
  uploading: 'Subiendo documento…',
  creating: 'Creando ejecución…',
};

export interface DocumentUploadCardProps {
  /** Archivo seleccionado (estado controlado por el padre). */
  file: File | null;
  onFileChange: (file: File | null) => void;
  semanticGrouping: boolean;
  onSemanticGroupingChange: (enabled: boolean) => void;
  /** Se invoca al pulsar «Generar casos de prueba». La lógica real vive en el padre. */
  onSubmit: () => void;
  /**
   * Fase del arranque. Si se pasa, decide etiquetas, bloqueo y el botón «Cancelar»;
   * `isSubmitting` queda derivado (`phase !== 'idle'`).
   */
  phase?: StartPhase;
  /** Cancela el arranque en curso. Sin él no se muestra el botón «Cancelar». */
  onCancel?: () => void;
  /** Una ejecución se está iniciando: bloquea el formulario y muestra un spinner (sin `phase`). */
  isSubmitting?: boolean;
  /** Deshabilita todo el formulario (p. ej. hay otra ejecución activa). */
  disabled?: boolean;
  /** Solo deshabilita el botón de envío (p. ej. ya hay una ejecución en seguimiento). */
  submitDisabled?: boolean;
  /** Por qué `submitDisabled` bloquea el envío: se muestra como tooltip del botón deshabilitado. */
  submitDisabledReason?: string;
  /** Error externo (p. ej. del backend) mostrado bajo la zona de carga. */
  errorMessage?: string;
  /** Aviso informativo visible sobre la zona de carga. */
  notice?: ReactNode;
  maxSizeMB?: number;
  sx?: SxProps<Theme>;
}

function getExtension(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function validateFile(file: File, maxSizeMB: number): string | null {
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(getExtension(file.name))) {
    return 'Formato no permitido. Usa un archivo PDF, DOCX o TXT.';
  }
  if (file.size === 0) return 'El archivo está vacío.';
  if (file.size > maxSizeMB * 1024 * 1024) return `El archivo supera el límite de ${maxSizeMB} MB.`;
  return null;
}

export function DocumentUploadCard({
  file,
  onFileChange,
  semanticGrouping,
  onSemanticGroupingChange,
  onSubmit,
  phase,
  onCancel,
  isSubmitting: isSubmittingProp = false,
  disabled = false,
  submitDisabled = false,
  submitDisabledReason,
  errorMessage,
  notice,
  maxSizeMB = DEFAULT_MAX_SIZE_MB,
  sx,
}: DocumentUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const switchHelpId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  // Archivo cuya vista previa está abierta: al quitarlo o cambiarlo deja de coincidir y se cierra.
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const previewOpen = previewFile !== null && previewFile === file;
  const contentRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  const isSubmitting = phase ? phase !== 'idle' : isSubmittingProp;
  const isCancelling = phase === 'cancelling';
  const showCancel = !!onCancel && isSubmitting;
  const submitLabel = phase
    ? (PHASE_LABELS[phase] ?? 'Generar casos de prueba')
    : isSubmitting
      ? 'Iniciando generación…'
      : 'Generar casos de prueba';
  // Esperando la decisión del modal no hay trabajo en curso: sin spinner.
  const showSpinner = phase
    ? phase === 'checking' || phase === 'uploading' || phase === 'creating'
    : isSubmitting;

  // Al desaparecer «Cancelar» el foco no se pierde: va al botón principal o, si está
  // deshabilitado, al contenedor de la tarjeta.
  useEffect(() => {
    if (isSubmitting || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (submitRef.current && !submitRef.current.disabled) submitRef.current.focus();
    else contentRef.current?.focus();
  }, [isSubmitting]);

  const handleCancel = () => {
    restoreFocus.current = true;
    onCancel?.();
  };

  const locked = disabled || isSubmitting;
  const canSubmit = !!file && !validationError && !locked && !submitDisabled;
  // Con el formulario bloqueado el propio botón ya dice en qué fase está: el motivo externo no aplica.
  const blockedReason = submitDisabled && !locked ? submitDisabledReason : undefined;
  const shownError = validationError ?? errorMessage;

  const openPicker = () => !locked && inputRef.current?.click();

  const handleFile = (candidate: File | undefined) => {
    if (!candidate) return;
    const error = validateFile(candidate, maxSizeMB);
    setValidationError(error);
    if (!error) onFileChange(candidate);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0]);
    e.target.value = ''; // permite volver a elegir el mismo archivo
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!locked) handleFile(e.dataTransfer.files?.[0]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const handleRemove = () => {
    setValidationError(null);
    setPreviewFile(null);
    onFileChange(null);
  };

  const submitButton = (
    <Button
      ref={submitRef}
      fullWidth
      variant="contained"
      size="large"
      disabled={!canSubmit}
      onClick={onSubmit}
      startIcon={showSpinner ? <CircularProgress size={18} color="inherit" /> : undefined}
      sx={{ flex: 1 }}
    >
      {submitLabel}
    </Button>
  );

  return (
    <BaseCard title="Nueva generación" sx={sx}>
      <Box
        ref={contentRef}
        tabIndex={-1}
        aria-busy={isSubmitting}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, flex: 1, outline: 'none' }}
      >
        {notice && (
          <Alert severity="info" variant="outlined">
            {notice}
          </Alert>
        )}

        <input
          ref={inputRef}
          type="file"
          hidden
          accept=".pdf,.docx,.txt"
          onChange={handleInputChange}
          disabled={locked}
          aria-label="Seleccionar documento"
        />

        {/* Misma caja y misma geometría en los dos estados: elegir, reemplazar o quitar el archivo
            cambia el contenido pero no el alto de la tarjeta ni de la zona de carga. */}
        <Box
          {...(file
            ? {}
            : {
                role: 'button' as const,
                tabIndex: locked ? -1 : 0,
                'aria-disabled': locked,
                'aria-describedby': hintId,
                'aria-label': 'Seleccionar o arrastrar un documento',
                onClick: openPicker,
                onKeyDown: handleKeyDown,
                onDragOver: (e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  if (!locked) setIsDragging(true);
                },
                onDragLeave: () => setIsDragging(false),
                onDrop: handleDrop,
              })}
          sx={(theme) => ({
            position: 'relative',
            display: 'flex',
            flexDirection: file ? 'row' : 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.75,
            px: 2,
            py: 4,
            textAlign: 'center',
            border: file ? '1.5px solid' : '1.5px dashed',
            borderColor: !file && isDragging ? 'primary.main' : 'divider',
            borderRadius: '12px',
            bgcolor:
              !file && isDragging
                ? `color-mix(in srgb, ${theme.palette.primary.main} 6%, white)`
                : 'background.default',
            cursor: file ? undefined : locked ? 'not-allowed' : 'pointer',
            opacity: !file && locked ? 0.6 : 1,
            transition: 'border-color .15s, background-color .15s',
            '&:hover': !file && !locked ? { borderColor: 'primary.main' } : undefined,
            '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
          })}
        >
          {file ? (
            <>
              {/* ~90 %: datos del archivo, centrados como en la zona de arrastre. */}
              <Box
                sx={{
                  flex: '1 1 0',
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.75,
                }}
              >
                <DescriptionOutlinedIcon color="primary" sx={{ fontSize: 36 }} aria-hidden />
                <Typography variant="subtitle2" noWrap title={file.name} sx={{ maxWidth: '100%' }}>
                  {file.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {getExtension(file.name).toUpperCase()} · {formatFileSize(file.size)}
                </Typography>
              </Box>
              {/* ~10 %: acciones en columna (28 px cada una + 2 de separación = 88 px, cabe en los 90 px del bloque). */}
              <Box
                sx={{
                  flex: '0 0 10%',
                  minWidth: 36,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.25,
                }}
              >
                <Tooltip title="Vista previa" placement="right">
                  <span style={{ display: 'flex' }}>
                    <IconButton
                      aria-label={`Ver vista previa de ${file.name}`}
                      color="success"
                      onClick={() => setPreviewFile(file)}
                      disabled={locked}
                      size="small"
                      sx={{ p: '2px' }}
                    >
                      <VisibilityOutlinedIcon />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Reemplazar archivo" placement="right">
                  <span style={{ display: 'flex' }}>
                    <IconButton
                      aria-label="Reemplazar archivo"
                      color="primary"
                      onClick={openPicker}
                      disabled={locked}
                      size="small"
                      sx={{ p: '2px' }}
                    >
                      <SwapHorizRoundedIcon />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Eliminar archivo" placement="right">
                  <span style={{ display: 'flex' }}>
                    <IconButton
                      aria-label="Eliminar archivo"
                      color="error"
                      onClick={handleRemove}
                      disabled={locked}
                      size="small"
                      sx={{ p: '2px' }}
                    >
                      <DeleteOutlineRoundedIcon />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </>
          ) : (
            <>
              <CloudUploadOutlinedIcon sx={{ fontSize: 36, color: 'primary.main' }} aria-hidden />
              <Typography variant="subtitle2">
                Arrastra tu documento aquí o{' '}
                <Box component="span" sx={{ color: 'primary.main', textDecoration: 'underline' }}>
                  selecciónalo
                </Box>
              </Typography>
              <Typography id={hintId} variant="caption" color="text.secondary">
                PDF, DOCX o TXT · máximo {maxSizeMB} MB
              </Typography>
            </>
          )}
        </Box>

        <LocalFilePreviewDialog open={previewOpen} file={file} onClose={() => setPreviewFile(null)} />

        {shownError && (
          <Alert severity="error" variant="outlined" role="alert">
            {shownError}
          </Alert>
        )}

        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 2,
            p: 1.5,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '12px',
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" id={`${switchHelpId}-label`}>
              Agrupación semántica
            </Typography>
            <Typography id={switchHelpId} variant="body2" color="text.secondary">
              Agrupa requisitos similares antes de generar los casos, para dar más contexto al modelo y reducir
              redundancias.
            </Typography>
          </Box>
          <Switch
            checked={semanticGrouping}
            onChange={(e) => onSemanticGroupingChange(e.target.checked)}
            disabled={locked}
            sx={{ flexShrink: 0 }}
            slotProps={{
              input: { 'aria-labelledby': `${switchHelpId}-label`, 'aria-describedby': switchHelpId },
            }}
          />
        </Box>

        <Box sx={{ mt: 'auto', display: 'flex', gap: 1.5 }}>
          {blockedReason ? (
            <Tooltip title={blockedReason} describeChild>
              {/* Un botón deshabilitado no emite eventos: el span sostiene el tooltip. */}
              <Box component="span" sx={{ flex: 1, display: 'flex' }}>
                {submitButton}
              </Box>
            </Tooltip>
          ) : (
            submitButton
          )}
          {showCancel && (
            <Button
              variant="outlined"
              color="error"
              size="large"
              onClick={handleCancel}
              disabled={isCancelling}
              aria-label="Cancelar la generación en curso"
              sx={{ flexShrink: 0 }}
            >
              {isCancelling ? 'Cancelando…' : 'Cancelar'}
            </Button>
          )}
        </Box>
      </Box>
    </BaseCard>
  );
}
