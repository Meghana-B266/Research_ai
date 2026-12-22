
import { useEffect, useState } from "react"

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import {
  BookOpen,
  Sparkles,
  Loader2,
  Clock,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertTriangle,
  Target,
  Lightbulb,
  ListChecks,
  X,
  FileText,
  Layers,
} from "lucide-react"

import {
  listPapers,
  getReadingPath,
  generateReadingPath,
  cancelTask,
  getApiErrorMessage,
} from "../api/client"

import type {
  ReadingSection,
  ReadingPathResponse,
} from "../api/client"

import clsx from "clsx"
import toast from "react-hot-toast"


// ============================================================
// TYPES
// ============================================================

interface Paper {
  id: string
  title: string
  year?: number | null
  authors?: string[]
}

type ReadingTaskResponse = Omit<
  ReadingPathResponse,
  "status"
> & {
  status: string
  task_id?: string | null
  task_status?: string
  progress?: number
  error?: string | null
  duplicate?: boolean
}


// ============================================================
// CONFIGURATION
// ============================================================

const SELECTED_PAPER_KEY =
  "research-reading-selected-paper"

const ACTIVE_STATUSES = [
  "queued",
  "running",
  "generating",
]

const PRIORITY_STYLES: Record<string, string> = {
  essential: "badge-green",
  recommended: "badge-blue",
  optional: "badge-warn",
}


// ============================================================
// LOCAL STORAGE HELPERS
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
    // Continue if local storage is unavailable.
  }
}

function progressKey(paperId: string) {
  return `research-reading-progress:${paperId}`
}

function loadProgress(paperId: string): string[] {
  try {
    const saved = JSON.parse(
      readStorage(progressKey(paperId), "[]")
    )

    return Array.isArray(saved)
      ? saved.filter(
          item => typeof item === "string"
        )
      : []
  } catch {
    return []
  }
}

function isGenerating(
  data?: ReadingTaskResponse
): boolean {
  return ACTIVE_STATUSES.includes(
    data?.task_status || data?.status || ""
  )
}

function normalizeList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is string =>
        typeof item === "string" &&
        item.trim().length > 0
    )
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()]
  }

  return []
}


// ============================================================
// MAIN READING PATH PAGE
// ============================================================

export default function ReadingPathPage() {

  const queryClient = useQueryClient()

  const [selectedPaper, setSelectedPaper] =
    useState<string>(() =>
      readStorage(SELECTED_PAPER_KEY)
    )

  const [completedSections, setCompletedSections] =
    useState<string[]>(() =>
      loadProgress(readStorage(SELECTED_PAPER_KEY))
    )

  const [expandedSections, setExpandedSections] =
    useState<string[]>([])


  // ==========================================================
  // LOAD RESEARCH PAPERS
  // ==========================================================

  const papersQuery = useQuery({
    queryKey: ["papers"],
    queryFn: listPapers,
    refetchOnMount: "always",
    retry: 1,
  })

  const papers: Paper[] =
    papersQuery.data?.papers || []

  const currentPaper = papers.find(
    paper => paper.id === selectedPaper
  )


  // ==========================================================
  // RESTORE SELECTED PAPER
  // ==========================================================

  useEffect(() => {

    if (!papersQuery.isSuccess) {
      return
    }

    if (
      selectedPaper &&
      papers.some(
        paper => paper.id === selectedPaper
      )
    ) {
      return
    }

    const nextPaper = papers[0]?.id || ""

    setSelectedPaper(nextPaper)
    setCompletedSections(loadProgress(nextPaper))
    setExpandedSections([])

    writeStorage(
      SELECTED_PAPER_KEY,
      nextPaper
    )

  }, [
    papersQuery.isSuccess,
    papers,
    selectedPaper,
  ])


  // ==========================================================
  // CHANGE SELECTED PAPER
  // ==========================================================

  function handlePaperChange(paperId: string) {

    setSelectedPaper(paperId)

    setCompletedSections(
      loadProgress(paperId)
    )

    setExpandedSections([])

    writeStorage(
      SELECTED_PAPER_KEY,
      paperId
    )
  }


  // ==========================================================
  // RECOVER READING PATH AND BACKGROUND STATUS
  // ==========================================================

  const readingPathQuery =
    useQuery<ReadingTaskResponse>({

      queryKey: [
        "reading-path",
        selectedPaper,
      ],

      queryFn: async () =>
        getReadingPath(selectedPaper),

      enabled: Boolean(selectedPaper),

      refetchInterval: query => {

        const data = query.state.data

        return isGenerating(data)
          ? 2000
          : 5000
      },

      refetchIntervalInBackground: true,

      refetchOnMount: "always",

      refetchOnWindowFocus: true,

      retry: 1,

      staleTime: 1000,

    })


  const readingPath = readingPathQuery.data

  const sections: ReadingSection[] =
    readingPath?.reading_path || []

  const generating = isGenerating(readingPath)

  const taskStatus =
    readingPath?.task_status ||
    readingPath?.status ||
    "not_generated"

  const generationProgress = Math.max(
    0,
    Math.min(
      100,
      readingPath?.progress || 0
    )
  )


  // ==========================================================
  // GENERATE READING PATH IN BACKGROUND
  // ==========================================================

  const generateMutation = useMutation({

    mutationFn: async ({
      paperId,
      force,
    }: {
      paperId: string
      force: boolean
    }) => {

      return generateReadingPath(
        paperId,
        force
      )
    },

    onSuccess: (data, variables) => {

      queryClient.setQueryData(
        [
          "reading-path",
          variables.paperId,
        ],
        data
      )

      queryClient.invalidateQueries({
        queryKey: [
          "reading-path",
          variables.paperId,
        ],
      })

      queryClient.invalidateQueries({
        queryKey: ["background-tasks"],
      })

      const response: ReadingTaskResponse = data

      if (response.duplicate) {

        toast(
          "Reading path generation is already running."
        )

      } else if (
        response.status === "success"
      ) {

        toast.success(
          "Reading path is ready."
        )

      } else {

        toast.success(
          "Reading path submitted for background generation."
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
  // CANCEL GENERATION
  // ==========================================================

  const cancelMutation = useMutation({

    mutationFn: ({
      taskId,
    }: {
      taskId: string
      paperId: string
    }) => cancelTask(taskId),

    onSuccess: (_, variables) => {

      toast.success(
        "Cancellation requested."
      )

      queryClient.invalidateQueries({
        queryKey: [
          "reading-path",
          variables.paperId,
        ],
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
  // HANDLE GENERATION
  // ==========================================================

  function handleGenerate(force = false) {

    if (!selectedPaper) {

      toast.error(
        "Please select a research paper."
      )

      return
    }

    if (
      generating ||
      generateMutation.isPending
    ) {
      return
    }

    if (force) {

      const confirmed = window.confirm(
        "Regenerate the reading path using AI?"
      )

      if (!confirmed) {
        return
      }
    }

    generateMutation.mutate({
      paperId: selectedPaper,
      force,
    })

  }


  // ==========================================================
  // HANDLE CANCELLATION
  // ==========================================================

  function handleCancel() {

    if (!readingPath?.task_id) {
      return
    }

    if (
      !window.confirm(
        "Cancel reading path generation?"
      )
    ) {
      return
    }

    cancelMutation.mutate({
      taskId: readingPath.task_id,
      paperId: selectedPaper,
    })

  }


  // ==========================================================
  // SECTION EXPANSION
  // ==========================================================

  function toggleSection(sectionId: string) {

    setExpandedSections(previous =>

      previous.includes(sectionId)

        ? previous.filter(
            id => id !== sectionId
          )

        : [...previous, sectionId]

    )
  }

  function expandAll() {

    setExpandedSections(
      sections.map(section => section.id)
    )

  }

  function collapseAll() {
    setExpandedSections([])
  }


  // ==========================================================
  // READING PROGRESS
  // ==========================================================

  function toggleCompleted(sectionId: string) {

    const updated = completedSections.includes(
      sectionId
    )

      ? completedSections.filter(
          id => id !== sectionId
        )

      : [...completedSections, sectionId]

    setCompletedSections(updated)

    writeStorage(
      progressKey(selectedPaper),
      JSON.stringify(updated)
    )
  }

  function resetProgress() {

    if (
      !window.confirm(
        "Reset your reading progress for this paper?"
      )
    ) {
      return
    }

    setCompletedSections([])

    writeStorage(
      progressKey(selectedPaper),
      "[]"
    )

    toast.success(
      "Reading progress reset."
    )
  }


  const completedCount = sections.filter(
    section =>
      completedSections.includes(section.id)
  ).length

  const readingProgress = sections.length

    ? Math.round(
        (completedCount / sections.length) * 100
      )

    : 0

  const remainingMinutes = sections

    .filter(
      section =>
        !completedSections.includes(section.id)
    )

    .reduce(
      (total, section) =>
        total + (section.estimated_minutes || 0),
      0
    )

  const totalMinutes = sections.reduce(
    (total, section) =>
      total + (section.estimated_minutes || 0),
    0
  )

  const warnings = normalizeList(
    readingPath?.warnings
  )


  // ==========================================================
  // PAGE UI
  // ==========================================================

  return (

    <div className="
      p-8
      space-y-6
      animate-fade-in
      max-w-6xl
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

          <BookOpen
            size={24}
            className="text-accent"
          />

          Smart Reading Path

        </h1>

        <p className="
          text-sm
          text-muted
          mt-2
        ">

          Follow an AI-generated reading guide
          to understand research papers efficiently.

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
          size={22}
          className="text-accent shrink-0"
        />

        <div>

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Background Reading Path Generation

          </h3>

          <p className="
            text-xs
            text-muted
            mt-1
            leading-relaxed
          ">

            Generate a reading path and continue
            exploring other pages. Your generation
            task continues on the backend, and its
            status is recovered when you return.

          </p>

        </div>

      </div>


      {/* PAPER SELECTION */}

      <div className="card space-y-4">

        <label className="
          text-sm
          font-medium
          text-text
        ">

          Select Research Paper

        </label>

        <select

          value={selectedPaper}

          onChange={event =>
            handlePaperChange(event.target.value)
          }

          disabled={papersQuery.isLoading}

          className="input w-full"

        >

          <option value="">

            Select a research paper...

          </option>

          {papers.map(paper => (

            <option
              key={paper.id}
              value={paper.id}
            >

              {paper.title}

              {paper.year
                ? ` (${paper.year})`
                : ""}

            </option>

          ))}

        </select>


        {papersQuery.isLoading && (

          <p className="
            text-xs
            text-muted
            flex
            items-center
            gap-2
          ">

            <Loader2
              size={14}
              className="animate-spin"
            />

            Loading research papers...

          </p>

        )}


        {papersQuery.isError && (

          <div className="space-y-2">

            <p className="text-sm text-danger">

              Unable to load research papers.

            </p>

            <button
              className="btn-secondary"
              onClick={() => papersQuery.refetch()}
            >

              Retry

            </button>

          </div>

        )}


        {papersQuery.isSuccess &&
          papers.length === 0 && (

            <p className="text-sm text-muted">

              Upload a research paper before
              generating a reading path.

            </p>

          )}


        {currentPaper && (

          <div className="
            flex
            items-start
            gap-3
            bg-bg
            border
            border-border
            rounded-lg
            p-3
          ">

            <FileText
              size={20}
              className="text-accent shrink-0"
            />

            <div>

              <p className="
                text-sm
                font-medium
                text-text
              ">

                {currentPaper.title}

              </p>

              <p className="
                text-xs
                text-muted
                mt-1
              ">

                {currentPaper.authors?.join(", ") ||
                  "Authors unavailable"}

                {currentPaper.year
                  ? ` · ${currentPaper.year}`
                  : ""}

              </p>

            </div>

          </div>

        )}


        {/* GENERATION BUTTONS */}

        <div className="
          flex
          flex-wrap
          items-center
          gap-3
        ">

          <button

            onClick={() => handleGenerate(false)}

            disabled={
              !selectedPaper ||
              generating ||
              generateMutation.isPending ||
              readingPathQuery.isLoading ||
              sections.length > 0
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
                  size={16}
                  className="animate-spin"
                />

              ) : (

                <Sparkles size={16} />

              )}

            {generateMutation.isPending

              ? "Submitting..."

              : generating

                ? "Generating Reading Path..."

                : sections.length > 0

                  ? "Reading Path Ready"

                  : "Generate Reading Path"}

          </button>


          {sections.length > 0 && (

            <button

              onClick={() => handleGenerate(true)}

              disabled={
                generating ||
                generateMutation.isPending
              }

              className="
                btn-secondary
                flex
                items-center
                gap-2
                disabled:opacity-50
              "

            >

              <RefreshCw size={15} />

              Regenerate

            </button>

          )}

        </div>

      </div>


      {/* LOADING EXISTING READING PATH */}

      {selectedPaper &&
        readingPathQuery.isLoading && (

          <div className="
            card
            flex
            items-center
            gap-3
            text-sm
            text-muted
          ">

            <Loader2
              size={18}
              className="animate-spin text-accent"
            />

            Recovering reading path status...

          </div>

        )}


      {/* BACKEND CONNECTION ERROR */}

      {readingPathQuery.isError && (

        <div className="
          card
          border-danger/30
          space-y-3
        ">

          <p className="text-sm text-danger">

            Unable to recover reading path status.

          </p>

          <p className="text-xs text-muted">

            {getApiErrorMessage(
              readingPathQuery.error
            )}

          </p>

          <button
            className="btn-secondary"
            onClick={() =>
              readingPathQuery.refetch()
            }
          >

            Retry Connection

          </button>

        </div>

      )}


      {/* GENERATION PROGRESS */}

      {generating && (

        <div className="
          card
          space-y-4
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

              {taskStatus === "queued" ? (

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

              <div>

                <h3 className="
                  text-sm
                  font-semibold
                  text-text
                ">

                  {taskStatus === "queued"

                    ? "Waiting in AI Queue"

                    : "Generating Smart Reading Path"}

                </h3>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                ">

                  {readingPath?.message ||
                    "Processing research sections..."}

                </p>

              </div>

            </div>

            <span className="
              text-xl
              font-bold
              text-accent
            ">

              {generationProgress}%

            </span>

          </div>


          <div className="
            h-2.5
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
                width: `${generationProgress}%`,
              }}

            />

          </div>


          <div className="
            bg-bg
            rounded-lg
            p-3
            space-y-2
          ">

            <p className="
              text-xs
              text-muted
              leading-relaxed
            ">

              The AI is analyzing paper sections
              and preparing summaries, key concepts,
              focus points and learning outcomes.

            </p>

            <p className="text-xs text-accent">

              You can safely navigate to other pages.

            </p>

          </div>


          {readingPath?.task_id && (

            <button

              onClick={handleCancel}

              disabled={cancelMutation.isPending}

              className="
                text-xs
                text-danger
                flex
                items-center
                gap-2
                disabled:opacity-50
              "

            >

              {cancelMutation.isPending ? (

                <Loader2
                  size={14}
                  className="animate-spin"
                />

              ) : (

                <X size={14} />

              )}

              {cancelMutation.isPending
                ? "Cancelling..."
                : "Cancel Generation"}

            </button>

          )}

        </div>

      )}


      {/* FAILED GENERATION */}

      {taskStatus === "failed" && (

        <div className="
          card
          border-danger/30
          space-y-3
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

            Reading Path Generation Failed

          </h3>

          <p className="text-xs text-muted">

            {readingPath?.error ||
              "Check Ollama and the backend terminal."}

          </p>

          <button

            onClick={() => handleGenerate(false)}

            disabled={generateMutation.isPending}

            className="
              btn-primary
              flex
              items-center
              gap-2
            "

          >

            <RefreshCw size={14} />

            Try Again

          </button>

        </div>

      )}


      {/* CANCELLED GENERATION */}

      {taskStatus === "cancelled" && (

        <div className="card space-y-2">

          <h3 className="
            text-sm
            font-medium
            text-text
          ">

            Generation Cancelled

          </h3>

          <p className="text-xs text-muted">

            You can generate the reading path again.

          </p>

        </div>

      )}


      {/* EMPTY READING PATH */}

      {selectedPaper &&
        !generating &&
        !readingPathQuery.isLoading &&
        !readingPathQuery.isError &&
        taskStatus === "not_generated" &&
        sections.length === 0 && (

          <div className="
            card
            text-center
            py-10
            space-y-3
          ">

            <BookOpen
              size={40}
              className="text-accent mx-auto"
            />

            <h3 className="
              text-lg
              font-semibold
              text-text
            ">

              Your Reading Guide Awaits

            </h3>

            <p className="
              text-sm
              text-muted
              max-w-lg
              mx-auto
            ">

              Generate a structured reading path
              with section summaries, important
              concepts and estimated reading times.

            </p>

          </div>

        )}


      {/* GENERATED READING PATH */}

      {sections.length > 0 && (

        <>

          {/* READING PATH HEADER */}

          <div className="
            flex
            flex-wrap
            items-center
            justify-between
            gap-3
          ">

            <h2 className="
              text-lg
              font-semibold
              text-text
              flex
              items-center
              gap-2
            ">

              <CheckCircle
                size={20}
                className="text-neon"
              />

              Your Personalized Reading Path

            </h2>

            {readingPath?.cached && (

              <span className="badge-green">

                Saved Reading Path

              </span>

            )}

          </div>


          {/* READING STATISTICS */}

          <div className="
            grid
            grid-cols-2
            lg:grid-cols-4
            gap-3
          ">

            <StatCard
              label="Total Sections"
              value={String(sections.length)}
              icon={<Layers size={20} />}
            />

            <StatCard
              label="Estimated Reading"
              value={`${totalMinutes} min`}
              icon={<Clock size={20} />}
            />

            <StatCard
              label="Completed"
              value={`${completedCount}/${sections.length}`}
              icon={<CheckCircle size={20} />}
            />

            <StatCard
              label="Remaining Time"
              value={`${remainingMinutes} min`}
              icon={<BookOpen size={20} />}
            />

          </div>


          {/* READING PROGRESS */}

          <div className="card space-y-4">

            <div className="
              flex
              items-center
              justify-between
            ">

              <h3 className="
                text-sm
                font-semibold
                text-text
              ">

                Your Reading Progress

              </h3>

              <span className="
                text-lg
                font-bold
                text-neon
              ">

                {readingProgress}%

              </span>

            </div>


            <div className="
              h-3
              bg-border
              rounded-full
              overflow-hidden
            ">

              <div

                className="
                  h-full
                  bg-neon
                  rounded-full
                  transition-all
                  duration-500
                "

                style={{
                  width: `${readingProgress}%`,
                }}

              />

            </div>


            <div className="
              flex
              items-center
              justify-between
              gap-3
            ">

              <p className="text-xs text-muted">

                {completedCount} of {sections.length}
                {" "}sections completed

              </p>

              <button

                onClick={resetProgress}

                disabled={completedCount === 0}

                className="
                  text-xs
                  text-muted
                  hover:text-danger
                  disabled:opacity-40
                "

              >

                Reset Progress

              </button>

            </div>


            {readingProgress === 100 && (

              <div className="
                bg-green-500/10
                border
                border-green-500/20
                rounded-lg
                p-3
                text-sm
                text-green-400
                flex
                items-center
                gap-2
              ">

                <CheckCircle size={18} />

                You have completed all reading sections.

              </div>

            )}

          </div>


          {/* GENERATION WARNINGS */}

          {warnings.length > 0 && (

            <div className="
              card
              border-warn/30
              space-y-3
            ">

              <h3 className="
                text-sm
                font-semibold
                text-warn
                flex
                items-center
                gap-2
              ">

                <AlertTriangle size={17} />

                Reading Path Notes

              </h3>

              {warnings.map((warning, index) => (

                <p
                  key={index}
                  className="
                    text-xs
                    text-muted
                    leading-relaxed
                  "
                >

                  {warning}

                </p>

              ))}

            </div>

          )}


          {/* EXPAND / COLLAPSE CONTROLS */}

          <div className="
            flex
            items-center
            justify-between
            flex-wrap
            gap-3
          ">

            <h3 className="
              text-sm
              font-semibold
              text-text
            ">

              Recommended Reading Order

            </h3>

            <div className="
              flex
              items-center
              gap-4
            ">

              <button
                onClick={expandAll}
                className="text-xs text-accent"
              >

                Expand All

              </button>

              <button
                onClick={collapseAll}
                className="text-xs text-muted"
              >

                Collapse All

              </button>

            </div>

          </div>


          {/* READING SECTION CARDS */}

          <div className="space-y-3">

            {sections.map((section, index) => (

              <ReadingSectionCard

                key={section.id}

                section={section}

                index={index}

                expanded={
                  expandedSections.includes(
                    section.id
                  )
                }

                completed={
                  completedSections.includes(
                    section.id
                  )
                }

                onToggle={() =>
                  toggleSection(section.id)
                }

                onComplete={() =>
                  toggleCompleted(section.id)
                }

              />

            ))}

          </div>


          <p className="
            text-xs
            text-muted
            leading-relaxed
          ">

            This reading path is AI-generated
            from the available paper text.
            Refer to the original research paper
            for complete technical details.

          </p>

        </>

      )}

    </div>

  )

}


// ============================================================
// STATISTICS COMPONENT
// ============================================================

function StatCard({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: React.ReactNode
}) {

  return (

    <div className="
      card
      flex
      items-center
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

        {icon}

      </div>

      <div>

        <p className="
          text-xs
          text-muted
        ">

          {label}

        </p>

        <p className="
          text-lg
          font-bold
          text-text
          mt-1
        ">

          {value}

        </p>

      </div>

    </div>

  )

}


// ============================================================
// READING SECTION COMPONENT
// ============================================================

function ReadingSectionCard({
  section,
  index,
  expanded,
  completed,
  onToggle,
  onComplete,
}: {
  section: ReadingSection
  index: number
  expanded: boolean
  completed: boolean
  onToggle: () => void
  onComplete: () => void
}) {

  const concepts = normalizeList(
    section.key_concepts
  )

  const focusPoints = normalizeList(
    section.focus_points
  )


  return (

    <div

      className={clsx(

        "card space-y-4 transition-all",

        completed &&
          "border-green-500/30"

      )}

    >

      {/* SECTION HEADER */}

      <div className="
        flex
        items-start
        gap-3
      ">

        <div

          className={clsx(

            "w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold",

            completed

              ? "bg-green-500/10 text-green-400"

              : "bg-accent/10 text-accent"

          )}

        >

          {completed ? (

            <CheckCircle size={20} />

          ) : (

            section.order || index + 1

          )}

        </div>


        <button

          onClick={onToggle}

          aria-expanded={expanded}

          className="
            flex-1
            min-w-0
            text-left
          "

        >

          <div className="
            flex
            flex-wrap
            items-center
            gap-2
          ">

            <h3 className="
              text-sm
              font-semibold
              text-text
            ">

              {section.section}

            </h3>

            <span

              className={
                PRIORITY_STYLES[section.priority] ||
                "badge-blue"
              }

            >

              {section.priority}

            </span>

          </div>


          <p className="
            text-xs
            text-muted
            mt-2
          ">

            {section.purpose}

          </p>


          <div className="
            flex
            flex-wrap
            items-center
            gap-3
            mt-2
            text-xs
            text-muted
          ">

            <span className="
              flex
              items-center
              gap-1
            ">

              <Clock size={12} />

              {section.estimated_minutes || 0} min

            </span>

            <span>

              {section.word_count || 0} words

            </span>

          </div>

        </button>


        <button

          onClick={onToggle}

          aria-label={
            expanded
              ? "Collapse section"
              : "Expand section"
          }

          className="text-muted"

        >

          {expanded ? (

            <ChevronUp size={18} />

          ) : (

            <ChevronDown size={18} />

          )}

        </button>

      </div>


      {/* EXPANDED SECTION DETAILS */}

      {expanded && (

        <div className="
          border-t
          border-border
          pt-4
          space-y-5
        ">


          {/* SECTION SUMMARY */}

          <div className="space-y-2">

            <h4 className="
              text-sm
              font-semibold
              text-text
              flex
              items-center
              gap-2
            ">

              <BookOpen
                size={16}
                className="text-accent"
              />

              Section Summary

            </h4>

            <p className="
              text-sm
              text-muted
              leading-relaxed
            ">

              {section.summary ||
                "Summary unavailable."}

            </p>

          </div>


          {/* KEY CONCEPTS */}

          {concepts.length > 0 && (

            <div className="space-y-2">

              <h4 className="
                text-sm
                font-semibold
                text-text
                flex
                items-center
                gap-2
              ">

                <Lightbulb
                  size={16}
                  className="text-warn"
                />

                Key Concepts

              </h4>

              <div className="
                flex
                flex-wrap
                gap-2
              ">

                {concepts.map((concept, i) => (

                  <span
                    key={i}
                    className="badge-purple"
                  >

                    {concept}

                  </span>

                ))}

              </div>

            </div>

          )}


          {/* FOCUS POINTS */}

          {focusPoints.length > 0 && (

            <div className="space-y-2">

              <h4 className="
                text-sm
                font-semibold
                text-text
                flex
                items-center
                gap-2
              ">

                <Target
                  size={16}
                  className="text-accent"
                />

                What to Focus On

              </h4>

              <ul className="space-y-2">

                {focusPoints.map((point, i) => (

                  <li
                    key={i}
                    className="
                      flex
                      items-start
                      gap-2
                      text-sm
                      text-muted
                    "
                  >

                    <span className="text-accent">

                      •

                    </span>

                    {point}

                  </li>

                ))}

              </ul>

            </div>

          )}


          {/* LEARNING OUTCOME */}

          {section.learning_outcome && (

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
                flex
                items-center
                gap-2
              ">

                <ListChecks size={17} />

                Learning Outcome

              </h4>

              <p className="
                text-sm
                text-muted
                leading-relaxed
              ">

                {section.learning_outcome}

              </p>

            </div>

          )}

        </div>

      )}


      {/* MARK SECTION COMPLETE */}

      <div className="
        border-t
        border-border
        pt-3
        flex
        justify-end
      ">

        <button

          onClick={onComplete}

          className={clsx(

            "flex items-center gap-2 text-xs font-medium rounded-lg px-3 py-2 transition-all",

            completed

              ? "bg-green-500/10 text-green-400"

              : "bg-accent/10 text-accent hover:bg-accent/20"

          )}

        >

          <CheckCircle size={15} />

          {completed

            ? "Completed — Undo"

            : "Mark as Completed"}

        </button>

      </div>

    </div>

  )

}
