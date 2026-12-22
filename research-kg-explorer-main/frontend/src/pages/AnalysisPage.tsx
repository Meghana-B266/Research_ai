
import { useState, useEffect } from "react"

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import {
  listPapers,
  getClaims,
  getAllNegResults,
  getCitationCtx,
  verifyClaimAdhoc,
  getClaimVerificationStatus,
  cancelClaimVerification,
  getApiErrorMessage,
  isTaskActive,
} from "../api/client"

import type {
  ClaimVerificationResponse,
} from "../api/client"

import {
  ShieldCheck,
  AlertTriangle,
  MessageSquareQuote,
  Loader2,
  ChevronDown,
  CheckCircle,
  Clock,
  X,
  RefreshCw,
} from "lucide-react"

import clsx from "clsx"

import toast from "react-hot-toast"


// ============================================================
// TYPES AND CONFIGURATION
// ============================================================

type Tab =
  | "claims"
  | "negative"
  | "citations"
  | "verify"


const TAB_STORAGE_KEY =
  "research-analysis-active-tab"

const PAPER_STORAGE_KEY =
  "research-analysis-selected-paper"


const TABS: {
  id: Tab
  label: string
  icon: any
}[] = [

  {
    id: "claims",
    label: "Claim Verifier",
    icon: ShieldCheck,
  },

  {
    id: "negative",
    label: "Negative Results",
    icon: AlertTriangle,
  },

  {
    id: "citations",
    label: "Citation Context",
    icon: MessageSquareQuote,
  },

  {
    id: "verify",
    label: "Verify a Claim",
    icon: ShieldCheck,
  },

]


const STRENGTH_BADGE: Record<string, string> = {

  strong: "badge-green",

  moderate: "badge-warn",

  weak: "badge-danger",

  unknown: "badge-blue",

}


const INTENT_BADGE: Record<string, string> = {

  supporting: "badge-green",

  criticizing: "badge-danger",

  mentioning: "badge-blue",

}


// ============================================================
// STORAGE HELPERS
// ============================================================

function readStorage(
  key: string,
  fallback = ""
): string {

  try {

    return localStorage.getItem(key) || fallback

  } catch {

    return fallback

  }

}


function writeStorage(
  key: string,
  value: string
) {

  try {

    localStorage.setItem(key, value)

  } catch {

    // Local storage may be unavailable.

  }

}


function getSavedTab(): Tab {

  const saved = readStorage(
    TAB_STORAGE_KEY,
    "claims"
  )

  if (
    saved === "claims" ||
    saved === "negative" ||
    saved === "citations" ||
    saved === "verify"
  ) {

    return saved

  }

  return "claims"

}


// ============================================================
// NORMALIZE AI RESPONSE
// ============================================================

function normalizeList(
  value?: string | string[] | null
): string[] {

  if (Array.isArray(value)) {

    return value.filter(
      item =>
        typeof item === "string" &&
        item.trim().length > 0
    )

  }

  if (
    typeof value === "string" &&
    value.trim()
  ) {

    return [value.trim()]

  }

  return []

}


// ============================================================
// MAIN ANALYSIS PAGE
// ============================================================

export default function AnalysisPage() {

  const [tab, setTab] =
    useState<Tab>(getSavedTab)

  const [selectedPaper, setSelectedPaper] =
    useState<string>(() =>
      readStorage(PAPER_STORAGE_KEY)
    )


  const papersQuery = useQuery({

    queryKey: ["papers"],

    queryFn: listPapers,

    refetchOnMount: "always",

  })


  const papers: any[] =
    papersQuery.data?.papers || []


  useEffect(() => {

    writeStorage(
      TAB_STORAGE_KEY,
      tab
    )

  }, [tab])


  useEffect(() => {

    writeStorage(
      PAPER_STORAGE_KEY,
      selectedPaper
    )

  }, [selectedPaper])


  return (

    <div className="
      p-8
      space-y-6
      animate-fade-in
    ">

      {/* PAGE HEADER */}

      <div>

        <h1 className="
          text-2xl
          font-bold
          text-text
          flex
          items-center
          gap-2
        ">

          <ShieldCheck

            size={22}

            className="text-accent"

          />

          Research Analysis

        </h1>

        <p className="
          text-sm
          text-muted
          mt-2
        ">

          Analyze research claims, negative
          results, citation relationships and
          supporting evidence.

        </p>

      </div>


      {/* ANALYSIS TABS */}

      <div className="
        flex
        gap-1
        bg-surface
        rounded-lg
        p-1
        w-fit
        flex-wrap
      ">

        {TABS.map(
          ({ id, label, icon: Icon }) => (

            <button

              key={id}

              onClick={() => setTab(id)}

              className={clsx(

                "px-3 py-1.5 text-sm rounded-md transition-all flex items-center gap-1.5",

                tab === id

                  ? "bg-accent text-white"

                  : "text-muted hover:text-text"

              )}

            >

              <Icon size={14} />

              {label}

            </button>

          )
        )}

      </div>


      {/* PAPER SELECTION */}

      {tab !== "verify" &&
        tab !== "negative" && (

          <div className="space-y-2">

            <select

              value={selectedPaper}

              onChange={(event) =>

                setSelectedPaper(
                  event.target.value
                )

              }

              className="input max-w-md w-full"

            >

              <option value="">

                Select a research paper...

              </option>

              {papers.map((paper) => (

                <option

                  key={paper.id}

                  value={paper.id}

                >

                  {
                    paper.title?.slice(0, 90) ||

                    "Untitled"
                  }

                </option>

              ))}

            </select>


            {papersQuery.isError && (

              <p className="
                text-xs
                text-danger
              ">

                Unable to load research papers.

              </p>

            )}

          </div>

        )}


      {/* CLAIM VERIFIER TAB */}

      {tab === "claims" && (

        <ClaimsTab
          paperId={selectedPaper}
        />

      )}


      {/* NEGATIVE RESULTS TAB */}

      {tab === "negative" && (

        <NegativeResultsTab />

      )}


      {/* CITATION CONTEXT TAB */}

      {tab === "citations" && (

        <CitationsTab
          paperId={selectedPaper}
        />

      )}


      {/* MANUAL CLAIM VERIFICATION TAB */}

      {tab === "verify" && (

        <AdhocVerifyTab />

      )}

    </div>

  )

}


// ============================================================
// CLAIMS TAB
// ============================================================

function ClaimsTab({
  paperId,
}: {
  paperId: string
}) {

  const query = useQuery({

    queryKey: [
      "claims",
      paperId,
    ],

    queryFn: () =>
      getClaims(paperId),

    enabled: Boolean(paperId),

    refetchOnMount: "always",

    refetchInterval: 5000,

  })


  const claims: any[] =
    query.data?.claims || []


  if (!paperId) {

    return (

      <EmptyHint
        text="Select a paper above to see its verified claims."
      />

    )

  }


  if (query.isLoading) {

    return (

      <LoadingHint
        text="Loading claims..."
      />

    )

  }


  if (query.isError) {

    return (

      <EmptyHint
        text="Unable to load claims. Check the backend connection."
      />

    )

  }


  if (claims.length === 0) {

    return (

      <EmptyHint

        text="No claims analyzed yet. If the paper is still processing, the results will appear automatically."

      />

    )

  }


  return (

    <div className="
      space-y-3
      max-w-3xl
    ">

      {claims.map((claim, index) => {

        const strength =

          typeof claim.strength === "string"

            ? claim.strength.toLowerCase()

            : "unknown"


        const score = Math.max(

          0,

          Math.min(
            100,
            Number(claim.score) || 0
          )

        )


        return (

          <div

            key={index}

            className="card space-y-3"

          >

            <div className="
              flex
              items-start
              justify-between
              gap-3
            ">

              <p className="
                text-sm
                text-text
                flex-1
              ">

                "{claim.text}"

              </p>

              <span

                className={
                  STRENGTH_BADGE[strength] ||
                  "badge-blue"
                }

              >

                {strength}

              </span>

            </div>


            <div className="
              flex
              items-center
              gap-2
            ">

              <div className="
                flex-1
                h-1.5
                bg-border
                rounded-full
                overflow-hidden
              ">

                <div

                  className={clsx(

                    "h-full rounded-full",

                    strength === "strong"

                      ? "bg-neon"

                      : strength === "weak"

                        ? "bg-danger"

                        : "bg-warn"

                  )}

                  style={{

                    width: `${score}%`,

                  }}

                />

              </div>

              <span className="
                text-xs
                text-muted
                font-mono
              ">

                {score}/100

              </span>

            </div>


            <p className="
              text-xs
              text-muted
            ">

              {claim.verdict}

            </p>

          </div>

        )

      })}

    </div>

  )

}


// ============================================================
// NEGATIVE RESULTS TAB
// ============================================================

function NegativeResultsTab() {

  const query = useQuery({

    queryKey: ["allNegResults"],

    queryFn: getAllNegResults,

    refetchOnMount: "always",

    refetchInterval: 5000,

  })


  const results: any[] =
    query.data?.results || []


  if (query.isLoading) {

    return (

      <LoadingHint
        text="Loading negative results..."
      />

    )

  }


  if (query.isError) {

    return (

      <EmptyHint
        text="Unable to load negative results."
      />

    )

  }


  if (results.length === 0) {

    return (

      <EmptyHint

        text="No negative results detected yet. Upload research papers to identify failed experiments, limitations and unsuccessful approaches."

      />

    )

  }


  return (

    <div className="
      space-y-3
      max-w-3xl
    ">

      {results.map((result, index) => (

        <div

          key={index}

          className="card space-y-2"

        >

          <div className="
            flex
            items-start
            justify-between
            gap-3
          ">

            <p className="
              text-sm
              font-medium
              text-text
            ">

              {result.paper}

              <span className="
                text-muted
                font-normal
              ">

                {" "}

                ({result.year || "Unknown year"})

              </span>

            </p>

            <span className="
              badge-warn
              flex
              items-center
              gap-1
            ">

              <AlertTriangle size={12} />

              {
                result.type ||

                "Limitation"
              }

            </span>

          </div>


          <p className="
            text-xs
            text-text/80
            italic
          ">

            "{result.phrase}"

          </p>

        </div>

      ))}

    </div>

  )

}


// ============================================================
// CITATION CONTEXT TAB
// ============================================================

function CitationsTab({
  paperId,
}: {
  paperId: string
}) {

  const query = useQuery({

    queryKey: [
      "citations",
      paperId,
    ],

    queryFn: () =>
      getCitationCtx(paperId),

    enabled: Boolean(paperId),

    refetchOnMount: "always",

    refetchInterval: 5000,

  })


  const citations: any[] =
    query.data?.citations || []


  if (!paperId) {

    return (

      <EmptyHint

        text="Select a paper above to see how it cites other research."

      />

    )

  }


  if (query.isLoading) {

    return (

      <LoadingHint
        text="Loading citation contexts..."
      />

    )

  }


  if (query.isError) {

    return (

      <EmptyHint
        text="Unable to load citation contexts."
      />

    )

  }


  if (citations.length === 0) {

    return (

      <EmptyHint

        text="No citation context is available yet. Citation analysis runs in the background after PDF upload."

      />

    )

  }


  return (

    <div className="
      space-y-3
      max-w-3xl
    ">

      {citations.map((citation, index) => {

        const intent =

          typeof citation.intent === "string"

            ? citation.intent.toLowerCase()

            : "mentioning"


        return (

          <div

            key={index}

            className="card space-y-2"

          >

            <div className="
              flex
              items-start
              justify-between
              gap-3
            ">

              <p className="
                text-sm
                text-text
                flex-1
              ">

                {citation.cited_title}

                <span className="
                  text-muted
                  text-xs
                ">

                  {" "}

                  ({
                    citation.cited_year ||
                    "Unknown year"
                  })

                </span>

              </p>


              <span

                className={

                  INTENT_BADGE[intent] ||

                  "badge-blue"

                }

              >

                {intent}

              </span>

            </div>


            {citation.sentiment && (

              <p className="
                text-xs
                text-muted
              ">

                Sentiment: {citation.sentiment}

              </p>

            )}


            {citation.explanation && (

              <p className="
                text-xs
                text-muted
                leading-relaxed
              ">

                {citation.explanation}

              </p>

            )}

          </div>

        )

      })}

    </div>

  )

}


// ============================================================
// BACKGROUND MANUAL CLAIM VERIFICATION
// ============================================================

function AdhocVerifyTab() {

  const queryClient =
    useQueryClient()


  const [claim, setClaim] =
    useState("")

  const [context, setContext] =
    useState("")

  const [showExample, setShowExample] =
    useState(false)

  const [restoredTaskId, setRestoredTaskId] =
    useState<string | null>(null)

  const [dismissedTaskId, setDismissedTaskId] =
    useState<string | null>(null)


  // ==========================================================
  // RECOVER BACKGROUND VERIFICATION STATUS
  // ==========================================================

  const statusQuery =
    useQuery<ClaimVerificationResponse>({

      queryKey: [
        "claim-verification-status",
      ],

      queryFn:
        getClaimVerificationStatus,

      refetchInterval: (query) => {

        const status =
          query.state.data?.status

        return isTaskActive(status)

          ? 2000

          : 5000

      },

      refetchOnMount: "always",

      refetchOnWindowFocus: true,

      retry: 1,

    })


  const latestTask =
    statusQuery.data


  const currentTask =

    latestTask?.task_id &&
    latestTask.task_id !== dismissedTaskId

      ? latestTask

      : undefined


  const processing =
    isTaskActive(currentTask?.status)


  // ==========================================================
  // RESTORE CLAIM AND CONTEXT
  // ==========================================================

  useEffect(() => {

    if (!currentTask?.task_id) {
      return
    }

    if (
      restoredTaskId === currentTask.task_id
    ) {
      return
    }

    setClaim(currentTask.claim || "")

    setContext(currentTask.context || "")

    setRestoredTaskId(
      currentTask.task_id
    )

  }, [
    currentTask,
    restoredTaskId,
  ])


  // ==========================================================
  // START CLAIM VERIFICATION
  // ==========================================================

  const verifyMutation = useMutation({

    mutationFn: (values: {
      claim: string
      context: string
    }) =>

      verifyClaimAdhoc(
        values.claim,
        values.context
      ),


    onSuccess: (data) => {

      setDismissedTaskId(null)

      queryClient.setQueryData(

        [
          "claim-verification-status",
        ],

        data

      )


      queryClient.invalidateQueries({

        queryKey: [
          "claim-verification-status",
        ],

      })


      queryClient.invalidateQueries({

        queryKey: [
          "background-tasks",
        ],

      })


      toast.success(

        data.duplicate

          ? "Claim verification is already running."

          : "Claim verification submitted."

      )

    },


    onError: (error) => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // CANCEL CLAIM VERIFICATION
  // ==========================================================

  const cancelMutation = useMutation({

    mutationFn: (taskId: string) =>
      cancelClaimVerification(taskId),


    onSuccess: () => {

      toast.success(
        "Cancellation requested."
      )

      statusQuery.refetch()

      queryClient.invalidateQueries({

        queryKey: [
          "background-tasks",
        ],

      })

    },


    onError: (error) => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // HANDLE VERIFICATION
  // ==========================================================

  function handleVerify() {

    if (!claim.trim()) {

      toast.error(
        "Please enter a research claim."
      )

      return

    }


    if (!context.trim()) {

      toast.error(
        "Please provide supporting context."
      )

      return

    }


    if (
      processing ||
      verifyMutation.isPending
    ) {

      return

    }


    verifyMutation.mutate({

      claim: claim.trim(),

      context: context.trim(),

    })

  }


  // ==========================================================
  // RESET CLAIM FORM
  // ==========================================================

  function resetForm() {

    if (currentTask?.task_id) {

      setDismissedTaskId(
        currentTask.task_id
      )

    }

    setClaim("")

    setContext("")

    verifyMutation.reset()

  }


  // ==========================================================
  // SAFE RESULT EXTRACTION
  // ==========================================================

  const result =

    currentTask?.status === "completed"

      ? currentTask.result

      : null


  const strength =

    result?.strength?.toLowerCase() ||

    "unknown"


  const score = Math.max(

    0,

    Math.min(
      100,
      Number(result?.score) || 0
    )

  )


  const evidence =
    normalizeList(
      result?.evidence_found
    )


  const gaps =
    normalizeList(
      result?.gaps
    )


  const warnings =
    normalizeList(
      result?.warnings
    )


  const progress = Math.max(

    0,

    Math.min(
      100,
      currentTask?.progress || 0
    )

  )


  // ==========================================================
  // CLAIM VERIFICATION UI
  // ==========================================================

  return (

    <div className="
      max-w-3xl
      space-y-4
    ">


      {/* BACKGROUND PROCESSING INFORMATION */}

      <div className="
        card
        flex
        items-start
        gap-3
        border-accent/20
      ">

        <Clock

          size={20}

          className="
            text-accent
            shrink-0
          "

        />

        <div>

          <p className="
            text-sm
            font-medium
            text-text
          ">

            Background Claim Verification

          </p>

          <p className="
            text-xs
            text-muted
            mt-1
          ">

            Verification continues on the backend
            while you navigate to other pages.
            Return here to recover your results.

          </p>

        </div>

      </div>


      {/* CLAIM INPUT FORM */}

      <div className="
        card
        space-y-4
      ">

        <p className="
          text-xs
          text-muted
          leading-relaxed
        ">

          Enter a research claim and its supporting
          context to evaluate the strength of the
          available evidence.

        </p>


        <div className="space-y-2">

          <label className="
            text-sm
            font-medium
            text-text
          ">

            Research Claim

          </label>

          <textarea

            value={claim}

            onChange={(event) =>
              setClaim(event.target.value)
            }

            disabled={
              processing ||
              verifyMutation.isPending
            }

            placeholder="Our proposed model improves detection accuracy compared with previous methods."

            className="
              input
              w-full
              h-20
              resize-y
            "

          />

        </div>


        <div className="space-y-2">

          <label className="
            text-sm
            font-medium
            text-text
          ">

            Supporting Research Context

          </label>

          <textarea

            value={context}

            onChange={(event) =>
              setContext(event.target.value)
            }

            disabled={
              processing ||
              verifyMutation.isPending
            }

            placeholder="Paste experimental results, datasets, evaluation metrics, baselines and supporting evidence..."

            className="
              input
              w-full
              h-36
              resize-y
            "

          />

        </div>


        {/* EXAMPLE BUTTON */}

        <button

          onClick={() =>
            setShowExample(!showExample)
          }

          className="
            text-xs
            text-accent
            flex
            items-center
            gap-1
          "

        >

          <ChevronDown

            size={14}

            className={clsx(

              "transition-transform",

              showExample &&
              "rotate-180"

            )}

          />

          {
            showExample

              ? "Hide example"

              : "Show example"
          }

        </button>


        {showExample && (

          <div className="
            text-xs
            text-muted
            bg-bg
            rounded-lg
            p-4
            border
            border-border
            space-y-3
          ">

            <p>

              <strong>Claim:</strong>

              {" "}Our model improves
              accuracy significantly.

            </p>

            <p>

              <strong>Context:</strong>

              {" "}We evaluated the model on
              200 test samples against a single
              baseline. No statistical significance
              test was reported.

            </p>

            <button

              disabled={
                processing ||
                verifyMutation.isPending
              }

              onClick={() => {

                setClaim(

                  "Our model improves accuracy significantly."

                )

                setContext(

                  "We evaluated the model on 200 test samples against a single baseline. No statistical significance test was reported."

                )

              }}

              className="
                text-accent
                font-medium
              "

            >

              Use this example

            </button>

          </div>

        )}


        {/* VERIFY BUTTON */}

        <div className="
          flex
          flex-wrap
          items-center
          gap-3
        ">

          <button

            onClick={handleVerify}

            disabled={

              !claim.trim() ||

              !context.trim() ||

              processing ||

              verifyMutation.isPending ||

              statusQuery.isLoading

            }

            className="
              btn-primary
              flex
              items-center
              gap-2
              disabled:opacity-50
              disabled:cursor-not-allowed
            "

          >

            {processing ||
              verifyMutation.isPending ? (

                <Loader2

                  size={16}

                  className="animate-spin"

                />

              ) : (

                <ShieldCheck size={16} />

              )}


            {

              verifyMutation.isPending

                ? "Submitting..."

                : processing

                  ? "Verifying Claim..."

                  : "Verify Claim"

            }

          </button>


          {!processing &&
            !verifyMutation.isPending && (

              <button

                onClick={resetForm}

                className="
                  btn-secondary
                  flex
                  items-center
                  gap-2
                "

              >

                <RefreshCw size={15} />

                New Claim

              </button>

            )}

        </div>

      </div>


      {/* API ERROR */}

      {statusQuery.isError && (

        <div className="
          card
          border-danger/30
          space-y-3
        ">

          <p className="
            text-sm
            text-danger
          ">

            Unable to recover claim verification status.

          </p>

          <button

            className="btn-secondary"

            onClick={() =>
              statusQuery.refetch()
            }

          >

            Retry

          </button>

        </div>

      )}


      {/* MUTATION ERROR */}

      {verifyMutation.isError && (

        <div className="
          card
          border-danger/30
          text-sm
          text-danger
        ">

          {
            getApiErrorMessage(
              verifyMutation.error
            )
          }

        </div>

      )}


      {/* BACKGROUND TASK PROGRESS */}

      {processing && currentTask && (

        <div className="
          card
          space-y-4
          border-accent/20
        ">

          <div className="
            flex
            items-center
            justify-between
            gap-3
          ">

            <div className="
              flex
              items-center
              gap-3
            ">

              {currentTask.status === "queued" ? (

                <Clock

                  size={21}

                  className="text-accent"

                />

              ) : (

                <Loader2

                  size={21}

                  className="
                    text-accent
                    animate-spin
                  "

                />

              )}

              <div>

                <p className="
                  text-sm
                  font-semibold
                  text-text
                ">

                  {

                    currentTask.status === "queued"

                      ? "Waiting for AI resources"

                      : "Evaluating Research Claim"

                  }

                </p>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  {currentTask.message}

                </p>

              </div>

            </div>


            <span className="
              text-lg
              font-semibold
              text-accent
            ">

              {progress}%

            </span>

          </div>


          <div className="
            h-2
            rounded-full
            bg-border
            overflow-hidden
          ">

            <div

              className="
                h-full
                bg-accent
                rounded-full
                transition-all
                duration-500
              "

              style={{

                width: `${progress}%`,

              }}

            />

          </div>


          <p className="
            text-xs
            text-muted
          ">

            You can switch to another page without
            interrupting this task.

          </p>


          {currentTask.task_id && (

            <button

              disabled={
                cancelMutation.isPending
              }

              onClick={() => {

                if (
                  currentTask.task_id &&
                  window.confirm(
                    "Cancel claim verification?"
                  )
                ) {

                  cancelMutation.mutate(
                    currentTask.task_id
                  )

                }

              }}

              className="
                text-xs
                text-danger
                flex
                items-center
                gap-2
              "

            >

              <X size={14} />

              {

                cancelMutation.isPending

                  ? "Cancelling..."

                  : "Cancel Verification"

              }

            </button>

          )}

        </div>

      )}


      {/* FAILED TASK */}

      {currentTask?.status === "failed" && (

        <div className="
          card
          border-danger/30
          space-y-2
        ">

          <h3 className="
            text-sm
            font-semibold
            text-danger
            flex
            items-center
            gap-2
          ">

            <AlertTriangle size={18} />

            Claim Verification Failed

          </h3>

          <p className="
            text-xs
            text-muted
          ">

            {

              currentTask.error ||

              "Check Ollama and the backend terminal, then try again."

            }

          </p>

        </div>

      )}


      {/* CANCELLED TASK */}

      {currentTask?.status === "cancelled" && (

        <div className="
          card
          space-y-2
        ">

          <p className="
            text-sm
            text-muted
          ">

            Claim verification was cancelled.
            You can submit it again.

          </p>

        </div>

      )}


      {/* COMPLETED VERIFICATION RESULT */}

      {result && (

        <div className="
          card
          space-y-5
          animate-slide-up
        ">


          {/* RESULT HEADER */}

          <div className="
            flex
            items-center
            gap-2
          ">

            <CheckCircle

              size={21}

              className="text-neon"

            />

            <h2 className="
              text-lg
              font-semibold
              text-text
            ">

              Verification Results

            </h2>

          </div>


          {/* VERIFIED CLAIM */}

          <div className="
            bg-bg
            border
            border-border
            rounded-lg
            p-4
          ">

            <p className="
              text-xs
              text-muted
              mb-2
            ">

              Evaluated Claim

            </p>

            <p className="
              text-sm
              text-text
            ">

              {

                result.claim ||

                currentTask?.claim

              }

            </p>

          </div>


          {/* STRENGTH AND SCORE */}

          <div className="
            flex
            items-center
            justify-between
          ">

            <span

              className={

                STRENGTH_BADGE[strength] ||

                "badge-blue"

              }

            >

              {strength.toUpperCase()}

            </span>

            <span className="
              text-sm
              text-muted
              font-mono
            ">

              {score}/100

            </span>

          </div>


          <div className="
            h-2
            bg-border
            rounded-full
            overflow-hidden
          ">

            <div

              className={clsx(

                "h-full rounded-full",

                strength === "strong"

                  ? "bg-neon"

                  : strength === "weak"

                    ? "bg-danger"

                    : "bg-warn"

              )}

              style={{

                width: `${score}%`,

              }}

            />

          </div>


          {/* AI VERDICT */}

          <div className="space-y-2">

            <h3 className="
              text-sm
              font-semibold
              text-text
            ">

              AI Verdict

            </h3>

            <p className="
              text-sm
              text-muted
              leading-relaxed
            ">

              {

                result.verdict ||

                "No verdict available."

              }

            </p>

          </div>


          {/* SUPPORTING EVIDENCE */}

          {evidence.length > 0 && (

            <div className="space-y-2">

              <h3 className="
                text-sm
                font-semibold
                text-neon
              ">

                Evidence Found

              </h3>

              <ul className="
                text-xs
                text-text/80
                list-disc
                list-inside
                space-y-2
              ">

                {evidence.map(

                  (item, index) => (

                    <li key={index}>

                      {item}

                    </li>

                  )

                )}

              </ul>

            </div>

          )}


          {/* RESEARCH GAPS */}

          {gaps.length > 0 && (

            <div className="space-y-2">

              <h3 className="
                text-sm
                font-semibold
                text-danger
              ">

                Research Gaps

              </h3>

              <ul className="
                text-xs
                text-text/80
                list-disc
                list-inside
                space-y-2
              ">

                {gaps.map(

                  (item, index) => (

                    <li key={index}>

                      {item}

                    </li>

                  )

                )}

              </ul>

            </div>

          )}


          {/* AI WARNINGS */}

          {warnings.length > 0 && (

            <div className="
              border
              border-warn/30
              rounded-lg
              p-4
              space-y-2
            ">

              <h3 className="
                text-sm
                font-semibold
                text-warn
              ">

                Analysis Warnings

              </h3>

              {warnings.map(

                (warning, index) => (

                  <p

                    key={index}

                    className="
                      text-xs
                      text-muted
                    "

                  >

                    {warning}

                  </p>

                )

              )}

            </div>

          )}


          {/* DISCLAIMER */}

          <p className="
            text-xs
            text-muted
            border-t
            border-border
            pt-3
          ">

            This assessment is generated by AI
            using the supplied context. It is not
            independent scientific verification.

          </p>

        </div>

      )}

    </div>

  )

}


// ============================================================
// EMPTY STATE COMPONENT
// ============================================================

function EmptyHint({
  text,
}: {
  text: string
}) {

  return (

    <div className="
      card
      max-w-2xl
      text-sm
      text-muted
    ">

      {text}

    </div>

  )

}


// ============================================================
// LOADING COMPONENT
// ============================================================

function LoadingHint({
  text,
}: {
  text: string
}) {

  return (

    <div className="
      flex
      items-center
      gap-2
      text-muted
      text-sm
    ">

      <Loader2

        size={15}

        className="animate-spin"

      />

      {text}

    </div>

  )

}
