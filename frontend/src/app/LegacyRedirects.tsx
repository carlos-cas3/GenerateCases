import { Navigate, useParams } from "react-router-dom";
import { executionDetailPath, resultDetailPath } from "./paths";

/** `/generation/:executionId` → `/generations/:executionId`, conservando el id. */
export function LegacyExecutionRedirect() {
    const { executionId = "" } = useParams();
    return <Navigate to={executionDetailPath(executionId)} replace />;
}

/** `/history/:executionId` → `/results/:executionId`, conservando el id. */
export function LegacyResultRedirect() {
    const { executionId = "" } = useParams();
    return <Navigate to={resultDetailPath(executionId)} replace />;
}
