
import { useState, useEffect } from "react"

import { useNavigate } from "react-router-dom"

import {
  Activity,
  X,
  Clock,
  Loader2,
  CheckCircle,
  AlertCircle,
  FileText,
  BookOpen,
  Brain,
  ShieldCheck,
  Trash2,
  RefreshCw,
  ArrowRight,
  Layers,
  Inbox,
  Ban,
} from "lucide-react"

import clsx from "clsx"

import { useTasks } from "../context/TaskContext"

import type {
  BackgroundTask,
  TaskType,
  TaskStatus,
} from "../api/client"


// ============================================================
// TYPES
// ============================================================

type FilterType =
  | "all"
  | "active"
  | "completed"
  | "failed"
  | "cancelled"


// ============================================================
// TASK CONFIGURATION
// ============================================================

const TASK_CONFIG = {

  pdf_upload: {

    label: "PDF Upload",

    icon: FileText,

    path: "/upload",

    color: "text-blue-400",

    background: "bg-blue-500/10",

  },

  reading_path: {

    label: "Reading Path",

    icon: BookOpen,

    path: "/reading-path",

    color: "text-purple-400",

    background: "bg-purple-500/10",

  },

  hypothesis: {

    label: "Hypothesis Engine",

    icon: Brain,

    path: "/hypothesis",

    color: "text-pink-400",

    background: "bg-pink-500/10",

  },

  claim_verification: {

    label: "Claim Verification",

    icon: ShieldCheck,

    path: "/analysis",

    color: "text-green-400",

    background: "bg-green-500/10",

  },

}


const STATUS_CONFIG = {

  queued: {

    label: "Queued",

    icon: Clock,

    color: "text-yellow-400",

    background: "bg-yellow-500/10",

  },

  running: {

    label: "Running",

    icon: Loader2,

    color: "text-blue-400",

    background: "bg-blue-500/10",

  },

  completed: {

    label: "Completed",

    icon: CheckCircle,

    color: "text-green-400",

    background: "bg-green-500/10",

  },

  failed: {

    label: "Failed",

    icon: AlertCircle,

    color: "text-red-400",

    background: "bg-red-500/10",

  },

  cancelled: {

    label: "Cancelled",

    icon: Ban,

    color: "text-gray-400",

    background: "bg-gray-500/10",

  },

}


// ============================================================
// TIME FORMATTER
// ============================================================

function formatTime(value?: string | null) {

  if (!value) {
    return "—"
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return "—"
  }

  return date.toLocaleTimeString([], {

    hour: "2-digit",

    minute: "2-digit",

  })

}


// ============================================================
// DURATION FORMATTER
// ============================================================

function formatDuration(
  task: BackgroundTask,
  now: number
): string {

  if (!task.started_at) {
    return "Not started"
  }

  const start =
    new Date(task.started_at).getTime()

  const end = task.completed_at

    ? new Date(task.completed_at).getTime()

    : now


  if (
    Number.isNaN(start) ||
    Number.isNaN(end)
  ) {
    return "—"
  }


  const seconds = Math.max(

    0,

    Math.floor(
      (end - start) / 1000
    )

  )


  const hours =
    Math.floor(seconds / 3600)

  const minutes =
    Math.floor((seconds % 3600) / 60)

  const remainingSeconds =
    seconds % 60


  if (hours > 0) {

    return `${hours}h ${minutes}m ${remainingSeconds}s`

  }


  if (minutes > 0) {

    return `${minutes}m ${remainingSeconds}s`

  }


  return `${remainingSeconds}s`

}


// ============================================================
// TASK STATUS BADGE
// ============================================================

function TaskStatusBadge({
  status,
}: {
  status: TaskStatus
}) {

  const config =
    STATUS_CONFIG[status]

  const StatusIcon =
    config.icon


  return (

    <span

      className={clsx(

        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",

        config.color,

        config.background

      )}

    >

      <StatusIcon

        size={12}

        className={

          status === "running"

            ? "animate-spin"

            : ""

        }

      />

      {config.label}

    </span>

  )

}


// ============================================================
// INDIVIDUAL TASK CARD
// ============================================================

function TaskCard({
  task,
  now,
}: {
  task: BackgroundTask
  now: number
}) {

  const navigate = useNavigate()

  const {
    cancelBackgroundTask,
    removeTask,
    closePanel,
  } = useTasks()


  const [busy, setBusy] =
    useState(false)


  const config =
    TASK_CONFIG[task.type as TaskType]

  const TaskIcon =
    config.icon


  const active =

    task.status === "queued" ||

    task.status === "running"


  const progress = Math.max(

    0,

    Math.min(
      100,
      task.progress || 0
    )

  )


  // ==========================================================
  // OPEN RELATED PAGE
  // ==========================================================

  function handleOpenPage() {

    try {

      if (
        task.type === "pdf_upload" &&
        task.resource_id
      ) {

        localStorage.setItem(

          "research-kg-current-upload",

          task.resource_id

        )

      }


      if (
        task.type === "reading_path" &&
        task.resource_id
      ) {

        localStorage.setItem(

          "research-reading-selected-paper",

          task.resource_id

        )

      }


      if (
        task.type === "claim_verification"
      ) {

        localStorage.setItem(

          "research-analysis-active-tab",

          "verify"

        )

      }

    } catch {

      // Navigation can continue even if
      // local storage is unavailable.

    }


    closePanel()

    navigate(config.path)

  }


  // ==========================================================
  // CANCEL TASK
  // ==========================================================

  async function handleCancel() {

    if (busy) {
      return
    }

    const confirmed = window.confirm(

      "Cancel this background task? " +

      "Already saved research data will not be removed."

    )

    if (!confirmed) {
      return
    }


    setBusy(true)

    try {

      await cancelBackgroundTask(
        task.id
      )

    } catch {

      // TaskContext displays API errors.

    } finally {

      setBusy(false)

    }

  }


  // ==========================================================
  // REMOVE TASK FROM HISTORY
  // ==========================================================

  async function handleRemove() {

    if (busy || active) {
      return
    }

    const confirmed = window.confirm(

      "Remove this task from history? " +

      "Results stored only in task history may no longer be available."

    )

    if (!confirmed) {
      return
    }


    setBusy(true)

    try {

      await removeTask(task.id)

    } catch {

      // TaskContext displays API errors.

    } finally {

      setBusy(false)

    }

  }


  // ==========================================================
  // TASK CARD UI
  // ==========================================================

  return (

    <div className="
      rounded-xl
      border
      border-border
      bg-surface
      p-4
      space-y-3
    ">


      {/* TASK HEADER */}

      <div className="
        flex
        items-start
        gap-3
      ">

        <div

          className={clsx(

            "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",

            config.background,

            config.color

          )}

        >

          <TaskIcon size={20} />

        </div>


        <div className="
          flex-1
          min-w-0
        ">

          <p className="
            text-xs
            text-muted
          ">

            {config.label}

          </p>

          <h3

            className="
              text-sm
              font-medium
              text-text
              break-words
              mt-1
            "

            title={task.title}

          >

            {task.title}

          </h3>

        </div>

      </div>


      {/* STATUS AND PROGRESS */}

      <div className="
        flex
        items-center
        justify-between
        gap-2
      ">

        <TaskStatusBadge
          status={task.status}
        />

        <span className="
          text-xs
          font-mono
          text-muted
        ">

          {progress}%

        </span>

      </div>


      {/* PROGRESS BAR */}

      <div className="
        h-2
        rounded-full
        bg-border
        overflow-hidden
      ">

        <div

          className={clsx(

            "h-full rounded-full transition-all duration-500",

            task.status === "completed"

              ? "bg-green-500"

              : task.status === "failed"

                ? "bg-red-500"

                : task.status === "cancelled"

                  ? "bg-gray-500"

                  : task.status === "queued"

                    ? "bg-yellow-500"

                    : "bg-accent"

          )}

          style={{

            width: `${progress}%`,

          }}

        />

      </div>


      {/* PROCESSING MESSAGE */}

      <p className="
        text-xs
        text-muted
        leading-relaxed
        break-words
      ">

        {task.message}

      </p>


      {/* ERROR MESSAGE */}

      {task.status === "failed" &&
        task.error && (

          <div className="
            rounded-lg
            border
            border-red-500/20
            bg-red-500/5
            p-3
          ">

            <p className="
              text-xs
              text-red-400
              break-words
            ">

              {task.error}

            </p>

          </div>

        )}


      {/* TIME INFORMATION */}

      <div className="
        grid
        grid-cols-2
        gap-3
        text-xs
        text-muted
      ">

        <div>

          <p>Submitted</p>

          <p className="
            text-text
            mt-1
          ">

            {formatTime(task.created_at)}

          </p>

        </div>


        <div>

          <p>Processing time</p>

          <p className="
            text-text
            mt-1
          ">

            {formatDuration(task, now)}

          </p>

        </div>

      </div>


      {/* TASK ACTIONS */}

      <div className="
        flex
        items-center
        justify-between
        gap-3
        border-t
        border-border
        pt-3
      ">

        <button

          onClick={handleOpenPage}

          className="
            flex
            items-center
            gap-1.5
            text-xs
            font-medium
            text-accent
            hover:opacity-80
          "

        >

          Open Page

          <ArrowRight size={13} />

        </button>


        {active ? (

          <button

            onClick={handleCancel}

            disabled={busy}

            className="
              flex
              items-center
              gap-1.5
              text-xs
              text-red-400
              hover:text-red-300
              disabled:opacity-50
            "

          >

            {busy ? (

              <Loader2

                size={13}

                className="animate-spin"

              />

            ) : (

              <X size={13} />

            )}

            Cancel

          </button>

        ) : (

          <button

            onClick={handleRemove}

            disabled={busy}

            className="
              flex
              items-center
              gap-1.5
              text-xs
              text-muted
              hover:text-red-400
              disabled:opacity-50
            "

          >

            {busy ? (

              <Loader2

                size={13}

                className="animate-spin"

              />

            ) : (

              <Trash2 size={13} />

            )}

            Remove

          </button>

        )}

      </div>

    </div>

  )

}


// ============================================================
// STATISTICS CARD
// ============================================================

function StatisticCard({
  label,
  value,
  color,
}: {
  label: string
  value: number
  color: string
}) {

  return (

    <div className="
      rounded-lg
      border
      border-border
      bg-bg
      p-3
      text-center
    ">

      <p

        className={clsx(

          "text-xl font-bold",

          color

        )}

      >

        {value}

      </p>

      <p className="
        text-xs
        text-muted
        mt-1
      ">

        {label}

      </p>

    </div>

  )

}


// ============================================================
// GLOBAL TASK PANEL
// ============================================================

export default function TaskPanel() {

  const {

    tasks,

    activeTasks,

    completedTasks,

    failedTasks,

    cancelledTasks,

    finishedTasks,

    statistics,

    activeCount,

    hasActiveTasks,

    isLoading,

    isError,

    error,

    isPanelOpen,

    isClearing,

    togglePanel,

    closePanel,

    refreshTasks,

    clearFinished,

  } = useTasks()


  const [filter, setFilter] =
    useState<FilterType>("all")

  const [refreshing, setRefreshing] =
    useState(false)

  const [now, setNow] =
    useState(Date.now())


  // ==========================================================
  // LIVE PROCESSING TIMER
  // ==========================================================

  useEffect(() => {

    if (!isPanelOpen) {
      return
    }

    setNow(Date.now())

    const timer = window.setInterval(

      () => setNow(Date.now()),

      1000

    )

    return () => {

      window.clearInterval(timer)

    }

  }, [isPanelOpen])


  // ==========================================================
  // CLOSE PANEL WITH ESCAPE
  // ==========================================================

  useEffect(() => {

    if (!isPanelOpen) {
      return
    }

    function handleKeyDown(
      event: KeyboardEvent
    ) {

      if (event.key === "Escape") {

        closePanel()

      }

    }

    window.addEventListener(

      "keydown",

      handleKeyDown

    )

    return () => {

      window.removeEventListener(

        "keydown",

        handleKeyDown

      )

    }

  }, [
    isPanelOpen,
    closePanel,
  ])


  // ==========================================================
  // FILTER TASKS
  // ==========================================================

  let filteredTasks = tasks

  switch (filter) {

    case "active":

      filteredTasks = activeTasks

      break

    case "completed":

      filteredTasks = completedTasks

      break

    case "failed":

      filteredTasks = failedTasks

      break

    case "cancelled":

      filteredTasks = cancelledTasks

      break

    default:

      filteredTasks = tasks

  }


  // ==========================================================
  // SORT TASKS
  // ==========================================================

  const sortedTasks = [

    ...filteredTasks

  ].sort((first, second) => {

    const priority: Record<TaskStatus, number> = {

      running: 0,

      queued: 1,

      failed: 2,

      completed: 3,

      cancelled: 4,

    }


    const difference =

      priority[first.status] -

      priority[second.status]


    if (difference !== 0) {

      return difference

    }


    return (

      new Date(second.created_at).getTime() -

      new Date(first.created_at).getTime()

    )

  })


  // ==========================================================
  // FILTER CONFIGURATION
  // ==========================================================

  const filters: {

    id: FilterType

    label: string

    count: number

  }[] = [

    {

      id: "all",

      label: "All",

      count: tasks.length,

    },

    {

      id: "active",

      label: "Active",

      count: activeTasks.length,

    },

    {

      id: "completed",

      label: "Completed",

      count: completedTasks.length,

    },

    {

      id: "failed",

      label: "Failed",

      count: failedTasks.length,

    },

    {

      id: "cancelled",

      label: "Cancelled",

      count: cancelledTasks.length,

    },

  ]


  // ==========================================================
  // MANUAL REFRESH
  // ==========================================================

  async function handleRefresh() {

    setRefreshing(true)

    try {

      await refreshTasks()

    } finally {

      setRefreshing(false)

    }

  }


  // ==========================================================
  // CLEAR FINISHED HISTORY
  // ==========================================================

  async function handleClearFinished() {

    if (!finishedTasks.length) {
      return
    }


    const confirmed = window.confirm(

      "Clear all finished task history? " +

      "Running and queued tasks will not be affected. " +

      "Hypothesis and claim verification results stored only in history may be lost."

    )


    if (!confirmed) {
      return
    }


    try {

      await clearFinished()

    } catch {

      // TaskContext displays API errors.

    }

  }


  // ==========================================================
  // PANEL UI
  // ==========================================================

  return (

    <>


      {/* FLOATING TASK BUTTON */}

      <button

        onClick={togglePanel}

        aria-label="Background tasks"

        aria-expanded={isPanelOpen}

        title="Background tasks"

        className={clsx(

          "fixed bottom-6 right-6 z-40",

          "w-14 h-14 rounded-full",

          "flex items-center justify-center",

          "bg-accent text-white shadow-xl",

          "hover:scale-105 transition-all"

        )}

      >

        {hasActiveTasks ? (

          <Loader2

            size={24}

            className="animate-spin"

          />

        ) : (

          <Activity size={24} />

        )}


        {activeCount > 0 && (

          <span className="
            absolute
            -top-1
            -right-1
            min-w-[22px]
            h-[22px]
            px-1
            rounded-full
            bg-red-500
            text-white
            text-xs
            font-bold
            flex
            items-center
            justify-center
          ">

            {activeCount}

          </span>

        )}

      </button>


      {/* BACKGROUND OVERLAY */}

      {isPanelOpen && (

        <div

          onClick={closePanel}

          className="
            fixed
            inset-0
            z-40
            bg-black/40
          "

        />

      )}


      {/* TASK DASHBOARD */}

      {isPanelOpen && (

        <aside

          role="dialog"

          aria-label="Background task dashboard"

          className="
            fixed
            top-0
            right-0
            bottom-0
            z-50
            w-full
            sm:w-[440px]
            bg-bg
            border-l
            border-border
            shadow-2xl
            flex
            flex-col
          "

        >


          {/* PANEL HEADER */}

          <div className="
            p-5
            border-b
            border-border
            space-y-4
          ">

            <div className="
              flex
              items-start
              justify-between
              gap-3
            ">

              <div>

                <h2 className="
                  text-lg
                  font-bold
                  text-text
                  flex
                  items-center
                  gap-2
                ">

                  <Layers

                    size={21}

                    className="text-accent"

                  />

                  Background Tasks

                </h2>

                <p className="
                  text-xs
                  text-muted
                  mt-2
                ">

                  Monitor all research operations.

                </p>

              </div>


              <div className="
                flex
                items-center
                gap-3
              ">

                <button

                  onClick={handleRefresh}

                  disabled={refreshing}

                  title="Refresh tasks"

                  aria-label="Refresh tasks"

                  className="
                    text-muted
                    hover:text-accent
                  "

                >

                  <RefreshCw

                    size={18}

                    className={

                      refreshing

                        ? "animate-spin"

                        : ""

                    }

                  />

                </button>


                <button

                  onClick={closePanel}

                  title="Close task panel"

                  aria-label="Close task panel"

                  className="
                    text-muted
                    hover:text-text
                  "

                >

                  <X size={21} />

                </button>

              </div>

            </div>


            {/* STATISTICS */}

            <div className="
              grid
              grid-cols-4
              gap-2
            ">

              <StatisticCard

                label="Running"

                value={statistics.running}

                color="text-blue-400"

              />

              <StatisticCard

                label="Queued"

                value={statistics.queued}

                color="text-yellow-400"

              />

              <StatisticCard

                label="Done"

                value={statistics.completed}

                color="text-green-400"

              />

              <StatisticCard

                label="Failed"

                value={statistics.failed}

                color="text-red-400"

              />

            </div>


            {/* FILTER BUTTONS */}

            <div className="
              flex
              gap-2
              flex-wrap
            ">

              {filters.map(item => (

                <button

                  key={item.id}

                  onClick={() =>
                    setFilter(item.id)
                  }

                  className={clsx(

                    "rounded-lg px-3 py-1.5 text-xs transition-all",

                    filter === item.id

                      ? "bg-accent text-white"

                      : "bg-surface text-muted hover:text-text"

                  )}

                >

                  {item.label} ({item.count})

                </button>

              ))}

            </div>

          </div>


          {/* SCROLLABLE TASK LIST */}

          <div className="
            flex-1
            overflow-y-auto
            p-4
            space-y-3
          ">


            {/* LOADING */}

            {isLoading && (

              <div className="
                flex
                flex-col
                items-center
                justify-center
                py-12
                gap-3
              ">

                <Loader2

                  size={26}

                  className="
                    text-accent
                    animate-spin
                  "

                />

                <p className="
                  text-sm
                  text-muted
                ">

                  Loading background tasks...

                </p>

              </div>

            )}


            {/* API ERROR */}

            {isError && (

              <div className="
                rounded-xl
                border
                border-red-500/20
                bg-red-500/5
                p-4
                space-y-3
              ">

                <AlertCircle

                  size={23}

                  className="text-red-400"

                />

                <p className="
                  text-sm
                  text-red-400
                ">

                  Unable to connect to task manager.

                </p>

                <p className="
                  text-xs
                  text-muted
                ">

                  {error}

                </p>

                <button

                  onClick={handleRefresh}

                  className="btn-secondary"

                >

                  Retry Connection

                </button>

              </div>

            )}


            {/* EMPTY STATE */}

            {!isLoading &&
              !isError &&
              sortedTasks.length === 0 && (

                <div className="
                  flex
                  flex-col
                  items-center
                  justify-center
                  text-center
                  py-14
                  gap-3
                ">

                  <Inbox

                    size={42}

                    className="text-muted"

                  />

                  <h3 className="
                    text-sm
                    font-semibold
                    text-text
                  ">

                    No tasks found

                  </h3>

                  <p className="
                    text-xs
                    text-muted
                    max-w-xs
                  ">

                    Start a PDF upload, reading
                    path, hypothesis generation
                    or claim verification to
                    monitor its progress here.

                  </p>

                </div>

              )}


            {/* TASK CARDS */}

            {sortedTasks.map(task => (

              <TaskCard

                key={task.id}

                task={task}

                now={now}

              />

            ))}

          </div>


          {/* PANEL FOOTER */}

          <div className="
            p-4
            border-t
            border-border
            space-y-3
          ">

            {hasActiveTasks && (

              <div className="
                flex
                items-start
                gap-2
                rounded-lg
                bg-accent/5
                p-3
              ">

                <Clock

                  size={16}

                  className="
                    text-accent
                    shrink-0
                    mt-0.5
                  "

                />

                <p className="
                  text-xs
                  text-muted
                  leading-relaxed
                ">

                  AI tasks are processed through
                  a controlled queue. You can
                  continue using other pages
                  while tasks are running.

                </p>

              </div>

            )}


            <button

              onClick={handleClearFinished}

              disabled={

                isClearing ||

                finishedTasks.length === 0

              }

              className="
                w-full
                flex
                items-center
                justify-center
                gap-2
                rounded-lg
                border
                border-border
                px-4
                py-2.5
                text-xs
                text-muted
                hover:text-red-400
                disabled:opacity-40
                disabled:cursor-not-allowed
              "

            >

              {isClearing ? (

                <Loader2

                  size={15}

                  className="animate-spin"

                />

              ) : (

                <Trash2 size={15} />

              )}

              Clear Finished Tasks

            </button>


            <p className="
              text-center
              text-xs
              text-muted
            ">

              {statistics.total} total tasks

              {" · "}

              {activeCount} active

            </p>

          </div>

        </aside>

      )}

    </>

  )

}
