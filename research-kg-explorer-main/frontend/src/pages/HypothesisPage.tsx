
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import {
  Sparkles,
  Loader2,
  Lightbulb,
  ArrowRightLeft,
  Clock,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  X,
  Brain,
  Layers,
} from "lucide-react"

import {
  generateHypothesis,
  getHypothesisStatus,
  cancelHypothesisGeneration,
  getApiErrorMessage,
} from "../api/client"

import type {
  Hypothesis,
  HypothesisResponse,
} from "../api/client"

import toast from "react-hot-toast"


// ============================================================
// CONFIGURATION
// ============================================================

const QUERY_KEY = ["hypothesis-status"]

const ACTIVE_STATUSES = [
  "queued",
  "running",
]


// ============================================================
// HELPER FUNCTIONS
// ============================================================

function isGenerating(
  data?: HypothesisResponse
): boolean {

  return ACTIVE_STATUSES.includes(
    data?.status || ""
  )

}


function normalizeConnections(
  value: unknown
): string[] {

  if (Array.isArray(value)) {

    return value.filter(
      (item): item is string =>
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


function formatDate(
  value?: string | null
): string {

  if (!value) {
    return ""
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ""
  }

  return date.toLocaleString()

}


// ============================================================
// MAIN HYPOTHESIS PAGE
// ============================================================

export default function HypothesisPage() {

  const queryClient = useQueryClient()


  // ==========================================================
  // RECOVER BACKGROUND TASK STATUS
  // ==========================================================

  const hypothesisQuery =
    useQuery<HypothesisResponse>({

      queryKey: QUERY_KEY,

      queryFn: getHypothesisStatus,

      refetchInterval: query => {

        const data = query.state.data

        return isGenerating(data)
          ? 2000
          : 5000

      },

      refetchIntervalInBackground: true,

      refetchOnMount: "always",

      refetchOnWindowFocus: true,

      refetchOnReconnect: true,

      staleTime: 1000,

      retry: 1,

    })


  // ==========================================================
  // CURRENT TASK DATA
  // ==========================================================

  const data = hypothesisQuery.data

  const status =
    data?.status || "not_generated"

  const generating =
    isGenerating(data)

  const hypotheses: Hypothesis[] =
    data?.hypotheses || []

  const progress = Math.max(

    0,

    Math.min(
      100,
      data?.progress || 0
    )

  )


  // ==========================================================
  // GENERATE HYPOTHESES
  // ==========================================================

  const generateMutation = useMutation({

    mutationFn: generateHypothesis,

    onSuccess: response => {

      queryClient.setQueryData(
        QUERY_KEY,
        response
      )

      queryClient.invalidateQueries({
        queryKey: QUERY_KEY,
      })

      queryClient.invalidateQueries({
        queryKey: ["background-tasks"],
      })

      if (response.duplicate) {

        toast(
          "Hypothesis generation is already running."
        )

      } else if (
        response.status === "completed"
      ) {

        toast.success(
          "Hypotheses generated successfully."
        )

      } else {

        toast.success(
          "Hypothesis generation submitted."
        )

      }

    },

    onError: error => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // CANCEL HYPOTHESIS GENERATION
  // ==========================================================

  const cancelMutation = useMutation({

    mutationFn: cancelHypothesisGeneration,

    onSuccess: () => {

      toast.success(
        "Cancellation requested."
      )

      queryClient.invalidateQueries({
        queryKey: QUERY_KEY,
      })

      queryClient.invalidateQueries({
        queryKey: ["background-tasks"],
      })

    },

    onError: error => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // GENERATE BUTTON HANDLER
  // ==========================================================

  function handleGenerate() {

    if (
      generating ||
      generateMutation.isPending
    ) {
      return
    }

    if (hypotheses.length > 0) {

      const confirmed = window.confirm(

        "Generate new research hypotheses? " +

        "The page will display the latest generation results."

      )

      if (!confirmed) {
        return
      }

    }

    generateMutation.mutate()

  }


  // ==========================================================
  // CANCEL BUTTON HANDLER
  // ==========================================================

  function handleCancel() {

    if (
      !generating ||
      cancelMutation.isPending
    ) {
      return
    }

    const confirmed = window.confirm(
      "Cancel hypothesis generation?"
    )

    if (!confirmed) {
      return
    }

    cancelMutation.mutate()

  }


  // ==========================================================
  // MAIN PAGE UI
  // ==========================================================

  return (

    <div className="
      p-8
      space-y-6
      animate-fade-in
      max-w-5xl
    ">


      {/* PAGE HEADER */}

      <div>

        <h1 className="
          text-2xl
          font-bold
          text-text
          flex
          items-center
          gap-3
        ">

          <Sparkles
            size={25}
            className="text-accent"
          />

          Hypothesis Engine

        </h1>

        <p className="
          text-sm
          text-muted
          mt-2
          leading-relaxed
        ">

          Discover potential research opportunities
          and new hypotheses by analyzing connections
          across your research knowledge graph.

        </p>

      </div>


      {/* BACKGROUND PROCESSING INFORMATION */}

      <div className="
        card
        flex
        items-start
        gap-3
        border-accent/20
      ">

        <Layers
          size={23}
          className="text-accent shrink-0"
        />

        <div>

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Background Hypothesis Generation

          </h3>

          <p className="
            text-xs
            text-muted
            mt-2
            leading-relaxed
          ">

            Hypothesis generation continues on the
            backend while you explore other pages.
            Return here anytime to recover the latest
            task status and generated hypotheses.

          </p>

        </div>

      </div>


      {/* GENERATION CONTROLS */}

      <div className="card space-y-4">

        <div className="
          flex
          items-start
          gap-4
        ">

          <div className="
            w-12
            h-12
            rounded-xl
            bg-accent/10
            text-accent
            flex
            items-center
            justify-center
            shrink-0
          ">

            <Brain size={25} />

          </div>

          <div>

            <h2 className="
              text-base
              font-semibold
              text-text
            ">

              AI-Powered Research Discovery

            </h2>

            <p className="
              text-sm
              text-muted
              mt-2
              leading-relaxed
            ">

              The AI analyzes relationships between
              research papers, methods, keywords
              and other available graph information
              to suggest potential research directions.

            </p>

          </div>

        </div>


        <div className="
          flex
          flex-wrap
          items-center
          gap-3
        ">

          <button

            onClick={handleGenerate}

            disabled={

              generating ||

              generateMutation.isPending ||

              hypothesisQuery.isLoading ||

              hypothesisQuery.isError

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

            {generating ||
              generateMutation.isPending ? (

                <Loader2
                  size={17}
                  className="animate-spin"
                />

              ) : hypotheses.length > 0 ? (

                <RefreshCw size={17} />

              ) : (

                <Sparkles size={17} />

              )}

            {generateMutation.isPending

              ? "Submitting Task..."

              : status === "queued"

                ? "Waiting in AI Queue..."

                : generating

                  ? "Generating Hypotheses..."

                  : hypotheses.length > 0

                    ? "Regenerate Hypotheses"

                    : "Generate Hypotheses"}

          </button>


          <button

            onClick={() =>
              hypothesisQuery.refetch()
            }

            disabled={
              hypothesisQuery.isFetching
            }

            className="
              btn-secondary
              flex
              items-center
              gap-2
              disabled:opacity-50
            "

          >

            <RefreshCw

              size={15}

              className={
                hypothesisQuery.isFetching
                  ? "animate-spin"
                  : ""
              }

            />

            Refresh Status

          </button>

        </div>

      </div>


      {/* INITIAL LOADING */}

      {hypothesisQuery.isLoading && (

        <div className="
          card
          flex
          items-center
          gap-3
        ">

          <Loader2
            size={21}
            className="animate-spin text-accent"
          />

          <p className="
            text-sm
            text-muted
          ">

            Recovering hypothesis generation status...

          </p>

        </div>

      )}


      {/* BACKEND CONNECTION ERROR */}

      {hypothesisQuery.isError && (

        <div className="
          card
          border-red-500/30
          space-y-3
        ">

          <h3 className="
            text-sm
            font-semibold
            text-red-400
            flex
            items-center
            gap-2
          ">

            <AlertTriangle size={19} />

            Unable to Connect to Backend

          </h3>

          <p className="
            text-sm
            text-muted
          ">

            {getApiErrorMessage(
              hypothesisQuery.error
            )}

          </p>

          <button

            onClick={() =>
              hypothesisQuery.refetch()
            }

            className="
              btn-secondary
              flex
              items-center
              gap-2
            "

          >

            <RefreshCw size={15} />

            Retry Connection

          </button>

        </div>

      )}


      {/* BACKGROUND GENERATION PROGRESS */}

      {generating && (

        <div className="
          card
          space-y-5
          border-accent/30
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

              <div className="
                w-12
                h-12
                rounded-xl
                bg-accent/10
                flex
                items-center
                justify-center
                shrink-0
              ">

                {status === "queued" ? (

                  <Clock
                    size={25}
                    className="text-accent"
                  />

                ) : (

                  <Loader2
                    size={25}
                    className="
                      text-accent
                      animate-spin
                    "
                  />

                )}

              </div>

              <div>

                <h3 className="
                  text-sm
                  font-semibold
                  text-text
                ">

                  {status === "queued"

                    ? "Waiting in AI Queue"

                    : "Generating Research Hypotheses"}

                </h3>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  {data?.message ||
                    "Analyzing research relationships..."}

                </p>

              </div>

            </div>


            <span className="
              text-xl
              font-bold
              text-accent
            ">

              {progress}%

            </span>

          </div>


          {/* PROGRESS BAR */}

          <div

            role="progressbar"

            aria-label="Hypothesis generation progress"

            aria-valuemin={0}

            aria-valuemax={100}

            aria-valuenow={progress}

            className="
              h-3
              bg-border
              rounded-full
              overflow-hidden
            "

          >

            <div

              className="
                h-full
                rounded-full
                bg-accent
                transition-all
                duration-500
              "

              style={{
                width: `${progress}%`,
              }}

            />

          </div>


          {/* PROCESSING STAGES */}

          <div className="
            bg-bg
            rounded-lg
            p-4
            space-y-3
          ">

            <ProcessingStage

              label="Analyze knowledge graph"

              completed={progress >= 30}

              active={
                status === "running" &&
                progress < 30
              }

            />

            <ProcessingStage

              label="Prepare research context"

              completed={progress >= 50}

              active={
                status === "running" &&
                progress >= 30 &&
                progress < 50
              }

            />

            <ProcessingStage

              label="Generate AI hypotheses"

              completed={progress >= 85}

              active={
                status === "running" &&
                progress >= 50 &&
                progress < 85
              }

            />

            <ProcessingStage

              label="Validate and prepare results"

              completed={progress >= 100}

              active={
                status === "running" &&
                progress >= 85 &&
                progress < 100
              }

            />

          </div>


          <p className="
            text-xs
            text-accent
            leading-relaxed
          ">

            You can navigate to Reading Path,
            Knowledge Graph, Author DNA or other
            pages without interrupting this task.

          </p>


          {/* CANCEL GENERATION */}

          <button

            onClick={handleCancel}

            disabled={cancelMutation.isPending}

            className="
              flex
              items-center
              gap-2
              text-xs
              text-red-400
              hover:text-red-300
              disabled:opacity-50
            "

          >

            {cancelMutation.isPending ? (

              <Loader2
                size={15}
                className="animate-spin"
              />

            ) : (

              <X size={15} />

            )}

            {cancelMutation.isPending

              ? "Cancelling..."

              : "Cancel Generation"}

          </button>

        </div>

      )}


      {/* FAILED TASK */}

      {status === "failed" && (

        <div className="
          card
          border-red-500/30
          space-y-3
        ">

          <h3 className="
            text-sm
            font-semibold
            text-red-400
            flex
            items-center
            gap-2
          ">

            <AlertTriangle size={19} />

            Hypothesis Generation Failed

          </h3>

          <p className="
            text-sm
            text-muted
            leading-relaxed
          ">

            {data?.error ||

              "Check whether Ollama, Neo4j and " +

              "the FastAPI backend are running."}

          </p>

          <button

            onClick={handleGenerate}

            disabled={generateMutation.isPending}

            className="
              btn-primary
              flex
              items-center
              gap-2
              disabled:opacity-50
            "

          >

            <RefreshCw size={15} />

            Try Again

          </button>

        </div>

      )}


      {/* CANCELLED TASK */}

      {status === "cancelled" && (

        <div className="card space-y-2">

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Generation Cancelled

          </h3>

          <p className="
            text-sm
            text-muted
          ">

            The background task was cancelled.
            You can start a new generation whenever
            you are ready.

          </p>

        </div>

      )}


      {/* INITIAL EMPTY STATE */}

      {!hypothesisQuery.isLoading &&
        !hypothesisQuery.isError &&
        !generateMutation.isPending &&
        status === "not_generated" && (

          <div className="
            card
            text-center
            py-12
            space-y-4
          ">

            <Lightbulb
              size={45}
              className="text-accent mx-auto"
            />

            <h3 className="
              text-lg
              font-semibold
              text-text
            ">

              Discover New Research Directions

            </h3>

            <p className="
              text-sm
              text-muted
              max-w-lg
              mx-auto
              leading-relaxed
            ">

              Upload research papers and build your
              knowledge graph. Then generate hypotheses
              to explore possible connections and
              research opportunities.

            </p>

          </div>

        )}


      {/* COMPLETED BUT NO HYPOTHESES */}

      {status === "completed" &&
        hypotheses.length === 0 && (

          <div className="
            card
            text-center
            py-8
            space-y-3
          ">

            <Lightbulb
              size={35}
              className="text-muted mx-auto"
            />

            <h3 className="
              text-base
              font-semibold
              text-text
            ">

              No Hypotheses Generated

            </h3>

            <p className="
              text-sm
              text-muted
              max-w-md
              mx-auto
            ">

              The AI did not return usable hypotheses.
              Try uploading additional related research
              papers or regenerating the results.

            </p>

          </div>

        )}


      {/* GENERATED HYPOTHESES */}

      {status === "completed" &&
        hypotheses.length > 0 && (

          <>


            {/* RESULTS HEADER */}

            <div className="
              card
              border-green-500/20
              space-y-3
            ">

              <div className="
                flex
                items-center
                gap-3
              ">

                <CheckCircle
                  size={25}
                  className="text-green-400"
                />

                <div>

                  <h2 className="
                    text-base
                    font-semibold
                    text-text
                  ">

                    Hypotheses Generated Successfully

                  </h2>

                  <p className="
                    text-xs
                    text-muted
                    mt-1
                  ">

                    {hypotheses.length} potential
                    research hypotheses discovered.

                  </p>

                </div>

              </div>


              {data?.completed_at && (

                <p className="
                  text-xs
                  text-muted
                ">

                  Generated on:{" "}

                  {formatDate(
                    data.completed_at
                  )}

                </p>

              )}

            </div>


            {/* HYPOTHESIS STATISTICS */}

            <div className="
              grid
              grid-cols-1
              sm:grid-cols-3
              gap-3
            ">

              <div className="card">

                <Lightbulb
                  size={21}
                  className="text-accent"
                />

                <p className="
                  text-2xl
                  font-bold
                  text-text
                  mt-3
                ">

                  {hypotheses.length}

                </p>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  Generated Hypotheses

                </p>

              </div>


              <div className="card">

                <ArrowRightLeft
                  size={21}
                  className="text-accent"
                />

                <p className="
                  text-2xl
                  font-bold
                  text-text
                  mt-3
                ">

                  {new Set(

                    hypotheses.flatMap(
                      hypothesis =>
                        normalizeConnections(
                          hypothesis.connects
                        )
                    )

                  ).size}

                </p>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  Unique Research Connections

                </p>

              </div>


              <div className="card">

                <CheckCircle
                  size={21}
                  className="text-green-400"
                />

                <p className="
                  text-2xl
                  font-bold
                  text-green-400
                  mt-3
                ">

                  Complete

                </p>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  Generation Status

                </p>

              </div>

            </div>


            {/* HYPOTHESIS CARDS */}

            <div className="space-y-4">

              <h2 className="
                text-lg
                font-semibold
                text-text
              ">

                Suggested Research Hypotheses

              </h2>


              {hypotheses.map(
                (hypothesis, index) => (

                  <HypothesisCard

                    key={index}

                    hypothesis={hypothesis}

                    index={index}

                  />

                )
              )}

            </div>


            {/* RESEARCH DISCLAIMER */}

            <div className="
              card
              border-yellow-500/20
              flex
              items-start
              gap-3
            ">

              <AlertTriangle
                size={19}
                className="
                  text-yellow-400
                  shrink-0
                "
              />

              <p className="
                text-xs
                text-muted
                leading-relaxed
              ">

                These hypotheses are AI-generated
                research suggestions, not scientifically
                verified findings. Validate them through
                literature reviews, experiments and
                independent research before using them
                in academic publications.

              </p>

            </div>

          </>

        )}

    </div>

  )

}


// ============================================================
// PROCESSING STAGE COMPONENT
// ============================================================

function ProcessingStage({
  label,
  completed,
  active,
}: {
  label: string
  completed: boolean
  active: boolean
}) {

  return (

    <div className="
      flex
      items-center
      gap-3
    ">

      {completed ? (

        <CheckCircle
          size={17}
          className="text-green-400"
        />

      ) : active ? (

        <Loader2
          size={17}
          className="
            text-accent
            animate-spin
          "
        />

      ) : (

        <Clock
          size={17}
          className="text-muted"
        />

      )}


      <span

        className={

          completed

            ? "text-xs text-green-400"

            : active

              ? "text-xs text-accent"

              : "text-xs text-muted"

        }

      >

        {label}

      </span>

    </div>

  )

}


// ============================================================
// HYPOTHESIS CARD COMPONENT
// ============================================================

function HypothesisCard({
  hypothesis,
  index,
}: {
  hypothesis: Hypothesis
  index: number
}) {

  const connections =
    normalizeConnections(
      hypothesis.connects
    )


  return (

    <div className="
      card
      space-y-5
    ">


      {/* HYPOTHESIS TITLE */}

      <div className="
        flex
        items-start
        gap-3
      ">

        <div className="
          w-10
          h-10
          rounded-lg
          bg-accent/10
          text-accent
          flex
          items-center
          justify-center
          shrink-0
        ">

          <Lightbulb size={21} />

        </div>

        <div className="flex-1 min-w-0">

          <p className="
            text-xs
            text-muted
          ">

            Hypothesis {index + 1}

          </p>

          <h3 className="
            text-base
            font-semibold
            text-text
            mt-1
            break-words
          ">

            {hypothesis.title ||
              `Research Hypothesis ${index + 1}`}

          </h3>

        </div>

      </div>


      {/* HYPOTHESIS STATEMENT */}

      <div className="
        bg-accent/5
        border
        border-accent/20
        rounded-lg
        p-4
        space-y-2
      ">

        <h4 className="
          text-sm
          font-semibold
          text-accent
        ">

          Proposed Hypothesis

        </h4>

        <p className="
          text-sm
          text-text
          leading-relaxed
        ">

          {hypothesis.hypothesis ||
            "Hypothesis statement unavailable."}

        </p>

      </div>


      {/* RESEARCH RATIONALE */}

      <div className="space-y-2">

        <h4 className="
          text-sm
          font-semibold
          text-text
          flex
          items-center
          gap-2
        ">

          <Brain
            size={17}
            className="text-accent"
          />

          Research Rationale

        </h4>

        <p className="
          text-sm
          text-muted
          leading-relaxed
        ">

          {hypothesis.rationale ||
            "No rationale was provided."}

        </p>

      </div>


      {/* CONNECTED RESEARCH CONCEPTS */}

      {connections.length > 0 && (

        <div className="
          border-t
          border-border
          pt-4
          space-y-3
        ">

          <h4 className="
            text-sm
            font-semibold
            text-text
            flex
            items-center
            gap-2
          ">

            <ArrowRightLeft
              size={17}
              className="text-accent"
            />

            Connected Research Concepts

          </h4>

          <div className="
            flex
            flex-wrap
            gap-2
          ">

            {connections.map(
              (connection, i) => (

                <span

                  key={i}

                  className="badge-purple"

                >

                  {connection}

                </span>

              )
            )}

          </div>

        </div>

      )}

    </div>

  )

}
