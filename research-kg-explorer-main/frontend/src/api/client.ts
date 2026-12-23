
/// <reference types="vite/client" />
import axios from "axios"

// ============================================================
// AXIOS CONFIGURATION
// ============================================================

export const cloudMode = Boolean(import.meta.env.VITE_API_BASE_URL)
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
})

export async function authenticate(accessCode: string) {
  await api.get("/auth/check", { headers: { Authorization: `Bearer ${accessCode}` } })
  api.defaults.headers.common.Authorization = `Bearer ${accessCode}`
}


// ============================================================
// BACKGROUND TASK TYPES
// ============================================================

export type TaskStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"

export type TaskType =
  | "pdf_upload"
  | "reading_path"
  | "hypothesis"
  | "claim_verification"

export interface BackgroundTask {
  id: string
  type: TaskType
  title: string
  resource_id: string | null
  status: TaskStatus
  progress: number
  message: string
  result?: any
  error: string | null
  metadata: Record<string, any>
  created_at: string
  updated_at: string
  started_at: string | null
  completed_at: string | null
  duplicate?: boolean
}

export interface TaskStatistics {
  total: number
  queued: number
  running: number
  completed: number
  failed: number
  cancelled: number
  active: number
}

export interface TaskListResponse {
  tasks: BackgroundTask[]
  count: number
  statistics: TaskStatistics
}

export interface TaskResultResponse {
  task_id: string
  status: TaskStatus
  progress?: number
  message?: string
  result: any
  error?: string | null
  completed_at?: string
}


// ============================================================
// BACKGROUND TASK MANAGEMENT API
// ============================================================

export const getAllTasks = (
  status?: TaskStatus,
  taskType?: TaskType,
  includeResults = false
): Promise<TaskListResponse> =>
  api
    .get<TaskListResponse>("/tasks/", {
      params: {
        status,
        task_type: taskType,
        include_results: includeResults,
      },
    })
    .then((r) => r.data)


export const getActiveTasks = () =>
  api
    .get("/tasks/active")
    .then((r) => r.data)


export const getTaskStatistics =
  (): Promise<TaskStatistics> =>
    api
      .get<TaskStatistics>("/tasks/statistics")
      .then((r) => r.data)


export const getCompletedTasks = () =>
  api
    .get("/tasks/completed")
    .then((r) => r.data)


export const getFailedTasks = () =>
  api
    .get("/tasks/failed")
    .then((r) => r.data)


export const getTasksByType = (
  taskType: TaskType
) =>
  api
    .get(`/tasks/type/${encodeURIComponent(taskType)}`)
    .then((r) => r.data)


export const getTask = (
  taskId: string
): Promise<BackgroundTask> =>
  api
    .get<BackgroundTask>(
      `/tasks/${encodeURIComponent(taskId)}`
    )
    .then((r) => r.data)


export const getTaskResult = (
  taskId: string
): Promise<TaskResultResponse> =>
  api
    .get<TaskResultResponse>(
      `/tasks/${encodeURIComponent(taskId)}/result`
    )
    .then((r) => r.data)


export const cancelTask = (
  taskId: string
) =>
  api
    .post(
      `/tasks/${encodeURIComponent(taskId)}/cancel`
    )
    .then((r) => r.data)


export const deleteTask = (
  taskId: string
) =>
  api
    .delete(
      `/tasks/${encodeURIComponent(taskId)}`
    )
    .then((r) => r.data)


export const clearFinishedTasks = () =>
  api
    .delete("/tasks/finished")
    .then((r) => r.data)


// ============================================================
// PDF UPLOAD TYPES
// ============================================================

export type UploadStatus =
  | "queued"
  | "extracting"
  | "saving"
  | "analyzing"
  | "completed"
  | "failed"
  | "cancelled"
  | "duplicate"
  | "saved"

export interface UploadResponse {
  paper_id: string
  task_id?: string | null
  filename?: string
  title?: string
  status: UploadStatus
  progress: number | null
  message: string
  graph_ready: boolean
  duplicate?: boolean
  error?: string | null
  warnings?: string[]
  authors?: string[]
  year?: number | null
  keywords?: string[]
  methods?: string[]
  saved_paper_id?: string
  created_at?: string
  updated_at?: string
}


// ============================================================
// RESEARCH PAPER MANAGEMENT API
// ============================================================

export const uploadPaper = (
  form: FormData
): Promise<UploadResponse> =>
  api
    .post<UploadResponse>(
      "/papers/upload",
      form
    )
    .then((r) => r.data)


export const getUploadStatus = (
  paperId: string
): Promise<UploadResponse> =>
  api
    .get<UploadResponse>(
      `/papers/status/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const listPapers = () =>
  api
    .get("/papers/")
    .then((r) => r.data)


export const getPaper = (
  paperId: string
) =>
  api
    .get(
      `/papers/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const deletePaper = (
  paperId: string
) =>
  api
    .delete(
      `/papers/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const clearAllPapers = () =>
  api
    .delete("/papers/")
    .then((r) => r.data)


// ============================================================
// KNOWLEDGE GRAPH API
// ============================================================

export const getGraph = (
  year?: number
) =>
  api
    .get("/graph/", {
      params:
        year !== undefined
          ? { year }
          : {},
    })
    .then((r) => r.data)


export const runPagerank = () =>
  api
    .post("/graph/pagerank")
    .then((r) => r.data)


export const explainNode = (
  type: string,
  name: string,
  id?: string
) =>
  api
    .get("/graph/node-explain", {
      params: {
        node_type: type,
        node_name: name,
        node_id: id,
      },
    })
    .then((r) => r.data)


export const getYearRange = () =>
  api
    .get("/graph/years")
    .then((r) => r.data)


// ============================================================
// AUTHOR DNA API
// ============================================================

export const listAuthors = () =>
  api
    .get("/authors/")
    .then((r) => r.data)


export const authorFingerprint = (
  name: string
) =>
  api
    .get(
      `/authors/${encodeURIComponent(name)}/fingerprint`
    )
    .then((r) => r.data)


export const compareAuthors = (
  author1: string,
  author2: string
) =>
  api
    .post("/authors/compare", {
      author1,
      author2,
    })
    .then((r) => r.data)


// ============================================================
// RESEARCH ANALYSIS API
// ============================================================

export const getClaims = (
  paperId: string
) =>
  api
    .get(
      `/analysis/claims/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const getNegResults = (
  paperId: string
) =>
  api
    .get(
      `/analysis/negative-results/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const getAllNegResults = () =>
  api
    .get("/analysis/all-negative-results")
    .then((r) => r.data)


export const getCitationCtx = (
  paperId: string
) =>
  api
    .get(
      `/analysis/citations/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


// ============================================================
// CLAIM VERIFICATION TYPES
// ============================================================

export interface ClaimVerificationResult {
  claim?: string
  strength: string
  score: number
  verdict: string
  evidence_found?: string[] | string
  gaps?: string[] | string
  warnings?: string[]
}

export interface ClaimVerificationResponse {
  task_id: string | null
  status: TaskStatus | "not_generated"
  progress: number
  message: string
  error?: string | null
  claim: string
  context: string
  result: ClaimVerificationResult | null
  strength?: string
  score?: number
  verdict?: string
  evidence_found?: string[] | string
  gaps?: string[] | string
  warnings?: string[]
  created_at?: string
  completed_at?: string | null
  duplicate?: boolean
}


// ============================================================
// BACKGROUND CLAIM VERIFICATION API
// ============================================================

export const verifyClaimAdhoc = (
  claim: string,
  context: string
): Promise<ClaimVerificationResponse> =>
  api
    .post<ClaimVerificationResponse>(
      "/analysis/verify-claim",
      {
        claim,
        context,
      }
    )
    .then((r) => r.data)


export const getClaimVerificationStatus =
  (): Promise<ClaimVerificationResponse> =>
    api
      .get<ClaimVerificationResponse>(
        "/analysis/verify-claim/status"
      )
      .then((r) => r.data)


export const getClaimTaskStatus = (
  taskId: string
): Promise<ClaimVerificationResponse> =>
  api
    .get<ClaimVerificationResponse>(
      `/analysis/verify-claim/status/${encodeURIComponent(taskId)}`
    )
    .then((r) => r.data)


export const getClaimVerificationHistory = () =>
  api
    .get("/analysis/verify-claim/history")
    .then((r) => r.data)


export const cancelClaimVerification = (
  taskId: string
) =>
  api
    .post(
      `/analysis/verify-claim/cancel/${encodeURIComponent(taskId)}`
    )
    .then((r) => r.data)


export const clearClaimVerificationHistory = () =>
  api
    .delete("/analysis/verify-claim/history")
    .then((r) => r.data)


// ============================================================
// HYPOTHESIS ENGINE TYPES
// ============================================================

export interface Hypothesis {
  title: string
  hypothesis: string
  rationale: string
  connects: string[]
}

export interface HypothesisResponse {
  task_id: string | null
  status: TaskStatus | "not_generated"
  progress: number
  message: string
  error?: string | null
  hypotheses: Hypothesis[]
  count?: number
  created_at?: string
  completed_at?: string | null
  duplicate?: boolean
}


// ============================================================
// BACKGROUND HYPOTHESIS ENGINE API
// ============================================================

export const generateHypothesis =
  (): Promise<HypothesisResponse> =>
    api
      .post<HypothesisResponse>(
        "/hypothesis/generate"
      )
      .then((r) => r.data)


export const getHypothesisStatus =
  (): Promise<HypothesisResponse> =>
    api
      .get<HypothesisResponse>(
        "/hypothesis/status"
      )
      .then((r) => r.data)


export const getHypothesisTaskStatus = (
  taskId: string
): Promise<HypothesisResponse> =>
  api
    .get<HypothesisResponse>(
      `/hypothesis/status/${encodeURIComponent(taskId)}`
    )
    .then((r) => r.data)


export const cancelHypothesisGeneration = () =>
  api
    .post("/hypothesis/cancel")
    .then((r) => r.data)


export const clearHypothesisHistory = () =>
  api
    .delete("/hypothesis/history")
    .then((r) => r.data)


// ============================================================
// TIMELINE API
// ============================================================

export const getYearlyStats = () =>
  api
    .get("/timeline/stats")
    .then((r) => r.data)


// ============================================================
// SMART READING PATH TYPES
// ============================================================

export interface ReadingSection {
  id: string
  order: number
  section: string

  priority:
    | "essential"
    | "recommended"
    | "optional"

  purpose: string
  estimated_minutes: number
  word_count: number
  summary: string
  key_concepts: string[]
  focus_points: string[]
  learning_outcome: string
  completed: boolean
}

export type ReadingPathStatus =
  | "success"
  | "partial"
  | "not_generated"
  | "queued"
  | "generating"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"

export interface ReadingPathResponse {
  paper_id: string
  title: string
  year?: number | null
  total_sections: number
  total_estimated_minutes: number
  reading_path: ReadingSection[]
  warnings?: string[]
  status: ReadingPathStatus
  cached: boolean
  generated_at?: string
  message?: string
  task_id?: string | null
  task_status?: TaskStatus
  progress?: number
  error?: string | null
  duplicate?: boolean
}


// ============================================================
// BACKGROUND SMART READING PATH API
// ============================================================

export const getReadingPath = (
  paperId: string
): Promise<ReadingPathResponse> =>
  api
    .get<ReadingPathResponse>(
      `/reading-path/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


export const generateReadingPath = (
  paperId: string,
  force = false
): Promise<ReadingPathResponse> =>
  api
    .post<ReadingPathResponse>(
      `/reading-path/${encodeURIComponent(paperId)}/generate`,
      null,
      {
        params: {
          force,
        },
      }
    )
    .then((r) => r.data)


export const deleteReadingPath = (
  paperId: string
) =>
  api
    .delete(
      `/reading-path/${encodeURIComponent(paperId)}`
    )
    .then((r) => r.data)


// ============================================================
// COMMON TASK STATUS HELPERS
// ============================================================

export const isTaskActive = (
  status?: string | null
): boolean => {
  return (
    status === "queued" ||
    status === "running" ||
    status === "generating" ||
    status === "extracting" ||
    status === "saving" ||
    status === "analyzing"
  )
}


export const isTaskFinished = (
  status?: string | null
): boolean => {
  return (
    status === "completed" ||
    status === "failed" ||
    status === "cancelled" ||
    status === "success" ||
    status === "partial" ||
    status === "duplicate" ||
    status === "saved"
  )
}


// ============================================================
// COMMON API ERROR HANDLER
// ============================================================

export const getApiErrorMessage = (
  error: unknown
): string => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail

    if (typeof detail === "string") {
      return detail
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item: any) => item.msg || "Invalid input")
        .join(", ")
    }

    if (!error.response) {
      return (
        "Unable to connect to the backend. " +
        "Make sure FastAPI is running."
      )
    }

    return error.message
  }

  if (error instanceof Error) {
    return error.message
  }

  return "An unexpected error occurred."
}


export default api
