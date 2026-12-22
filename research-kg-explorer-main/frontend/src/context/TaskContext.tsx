
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react"

import type { ReactNode } from "react"

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"

import toast from "react-hot-toast"

import {
  getAllTasks,
  getTask,
  cancelTask,
  deleteTask,
  clearFinishedTasks,
  getApiErrorMessage,
} from "../api/client"

import type {
  BackgroundTask,
  TaskStatistics,
  TaskType,
} from "../api/client"


// ============================================================
// CONFIGURATION
// ============================================================

const TASK_QUERY_KEY = ["background-tasks"]

const ACTIVE_STATUSES = [
  "queued",
  "running",
]

const TERMINAL_STATUSES = [
  "completed",
  "failed",
  "cancelled",
]

const EMPTY_STATISTICS: TaskStatistics = {
  total: 0,
  queued: 0,
  running: 0,
  completed: 0,
  failed: 0,
  cancelled: 0,
  active: 0,
}


// ============================================================
// CONTEXT INTERFACE
// ============================================================

interface TaskContextValue {

  tasks: BackgroundTask[]

  activeTasks: BackgroundTask[]

  queuedTasks: BackgroundTask[]

  runningTasks: BackgroundTask[]

  completedTasks: BackgroundTask[]

  failedTasks: BackgroundTask[]

  cancelledTasks: BackgroundTask[]

  finishedTasks: BackgroundTask[]

  statistics: TaskStatistics

  activeCount: number

  hasActiveTasks: boolean

  isLoading: boolean

  isError: boolean

  error: string | null

  isPanelOpen: boolean

  isCancelling: boolean

  isClearing: boolean

  openPanel: () => void

  closePanel: () => void

  togglePanel: () => void

  refreshTasks: () => Promise<void>

  findTask: (
    taskId: string
  ) => BackgroundTask | undefined

  findActiveTask: (
    taskType: TaskType,
    resourceId?: string
  ) => BackgroundTask | undefined

  getTasksByType: (
    taskType: TaskType
  ) => BackgroundTask[]

  getTaskDetails: (
    taskId: string
  ) => Promise<BackgroundTask>

  cancelBackgroundTask: (
    taskId: string
  ) => Promise<void>

  removeTask: (
    taskId: string
  ) => Promise<void>

  clearFinished: () => Promise<void>

}


// ============================================================
// CREATE CONTEXT
// ============================================================

const TaskContext =
  createContext<TaskContextValue | undefined>(
    undefined
  )


// ============================================================
// TASK PROVIDER
// ============================================================

export function TaskProvider({
  children,
}: {
  children: ReactNode
}) {

  const queryClient = useQueryClient()

  const [isPanelOpen, setIsPanelOpen] =
    useState(false)

  const previousStatuses = useRef(
    new Map<string, string>()
  )

  const initialized = useRef(false)


  // ==========================================================
  // GLOBAL BACKGROUND TASK POLLING
  // ==========================================================

  const taskQuery = useQuery({

    queryKey: TASK_QUERY_KEY,

    queryFn: () => getAllTasks(),

    refetchInterval: (query) => {

      const tasks =
        query.state.data?.tasks || []

      const hasActive = tasks.some(
        task =>
          ACTIVE_STATUSES.includes(task.status)
      )

      return hasActive
        ? 2000
        : 5000

    },

    refetchIntervalInBackground: true,

    refetchOnWindowFocus: true,

    refetchOnReconnect: true,

    refetchOnMount: "always",

    staleTime: 1000,

    retry: 1,

  })


  // ==========================================================
  // TASK COLLECTIONS
  // ==========================================================

  const tasks = useMemo(

    () => taskQuery.data?.tasks || [],

    [taskQuery.data]

  )


  const activeTasks = useMemo(

    () =>
      tasks.filter(task =>
        ACTIVE_STATUSES.includes(task.status)
      ),

    [tasks]

  )


  const queuedTasks = useMemo(

    () =>
      tasks.filter(
        task => task.status === "queued"
      ),

    [tasks]

  )


  const runningTasks = useMemo(

    () =>
      tasks.filter(
        task => task.status === "running"
      ),

    [tasks]

  )


  const completedTasks = useMemo(

    () =>
      tasks.filter(
        task => task.status === "completed"
      ),

    [tasks]

  )


  const failedTasks = useMemo(

    () =>
      tasks.filter(
        task => task.status === "failed"
      ),

    [tasks]

  )


  const cancelledTasks = useMemo(

    () =>
      tasks.filter(
        task => task.status === "cancelled"
      ),

    [tasks]

  )


  const finishedTasks = useMemo(

    () =>
      tasks.filter(task =>
        TERMINAL_STATUSES.includes(task.status)
      ),

    [tasks]

  )


  const statistics =
    taskQuery.data?.statistics ||
    EMPTY_STATISTICS


  const activeCount =
    activeTasks.length


  const hasActiveTasks =
    activeCount > 0


  // ==========================================================
  // REFRESH RELATED PAGE DATA
  // ==========================================================

  const refreshRelatedData = useCallback(

    (task: BackgroundTask) => {

      switch (task.type) {

        case "pdf_upload":

          queryClient.invalidateQueries({
            queryKey: ["papers"],
          })

          queryClient.invalidateQueries({
            queryKey: ["graph"],
          })

          queryClient.invalidateQueries({
            queryKey: ["years"],
          })

          queryClient.invalidateQueries({
            queryKey: ["authors"],
          })

          queryClient.invalidateQueries({
            queryKey: ["timeline"],
          })

          queryClient.invalidateQueries({
            queryKey: ["claims"],
          })

          queryClient.invalidateQueries({
            queryKey: ["citations"],
          })

          queryClient.invalidateQueries({
            queryKey: ["negative-results"],
          })

          queryClient.invalidateQueries({
            queryKey: ["allNegResults"],
          })

          queryClient.invalidateQueries({
            queryKey: ["pdf-upload-tasks"],
          })

          queryClient.invalidateQueries({
            queryKey: ["upload-status"],
          })

          break


        case "reading_path":

          queryClient.invalidateQueries({
            queryKey: ["reading-path"],
          })

          break


        case "hypothesis":

          queryClient.invalidateQueries({
            queryKey: ["hypothesis"],
          })

          queryClient.invalidateQueries({
            queryKey: ["hypothesis-status"],
          })

          break


        case "claim_verification":

          queryClient.invalidateQueries({
            queryKey: [
              "claim-verification-status",
            ],
          })

          break


        default:

          break

      }

    },

    [queryClient]

  )


  // ==========================================================
  // GLOBAL TASK NOTIFICATIONS
  // ==========================================================

  useEffect(() => {

    if (!taskQuery.isSuccess) {
      return
    }

    const currentStatuses =
      new Map<string, string>()


    for (const task of tasks) {

      currentStatuses.set(
        task.id,
        task.status
      )

      const previousStatus =
        previousStatuses.current.get(task.id)


      // Do not notify for old completed tasks
      // when the application first loads.

      if (!initialized.current) {
        continue
      }


      if (
        previousStatus === task.status
      ) {
        continue
      }


      // Refresh related data whenever a task
      // is newly observed in a terminal state.

      if (
        TERMINAL_STATUSES.includes(task.status)
      ) {

        refreshRelatedData(task)

      }


      // Notifications are shown for tasks
      // previously observed by this provider.

      if (!previousStatus) {
        continue
      }


      if (task.status === "completed") {

        toast.success(
          `${task.title} completed.`,
          {
            id: `task-${task.id}-completed`,
            duration: 4000,
          }
        )

      } else if (task.status === "failed") {

        toast.error(
          task.error ||
          `${task.title} failed.`,
          {
            id: `task-${task.id}-failed`,
            duration: 5000,
          }
        )

      } else if (task.status === "cancelled") {

        toast(
          `${task.title} cancelled.`,
          {
            id: `task-${task.id}-cancelled`,
          }
        )

      }

    }


    previousStatuses.current =
      currentStatuses

    initialized.current = true

  }, [
    tasks,
    taskQuery.isSuccess,
    refreshRelatedData,
  ])


  // ==========================================================
  // REFRESH TASKS
  // ==========================================================

  const refreshTasks = useCallback(

    async () => {

      await queryClient.invalidateQueries({
        queryKey: TASK_QUERY_KEY,
      })

    },

    [queryClient]

  )


  // ==========================================================
  // CANCEL TASK MUTATION
  // ==========================================================

  const cancelMutation = useMutation({

    mutationFn: (taskId: string) =>
      cancelTask(taskId),

    onSuccess: async () => {

      toast.success(
        "Cancellation requested."
      )

      await refreshTasks()

    },

    onError: (error) => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // DELETE TASK MUTATION
  // ==========================================================

  const deleteMutation = useMutation({

    mutationFn: (taskId: string) =>
      deleteTask(taskId),

    onSuccess: async () => {

      await refreshTasks()

      toast.success(
        "Task removed from history."
      )

    },

    onError: (error) => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // CLEAR FINISHED TASKS MUTATION
  // ==========================================================

  const clearMutation = useMutation({

    mutationFn: clearFinishedTasks,

    onSuccess: async () => {

      await refreshTasks()

      toast.success(
        "Finished task history cleared."
      )

    },

    onError: (error) => {

      toast.error(
        getApiErrorMessage(error)
      )

    },

  })


  // ==========================================================
  // FIND TASK BY ID
  // ==========================================================

  const findTask = useCallback(

    (taskId: string) => {

      return tasks.find(
        task => task.id === taskId
      )

    },

    [tasks]

  )


  // ==========================================================
  // FIND ACTIVE TASK
  // ==========================================================

  const findActiveTask = useCallback(

    (
      taskType: TaskType,
      resourceId?: string
    ) => {

      return activeTasks.find(task => {

        if (task.type !== taskType) {
          return false
        }

        if (resourceId !== undefined) {

          return task.resource_id === resourceId

        }

        return true

      })

    },

    [activeTasks]

  )


  // ==========================================================
  // GET TASKS BY TYPE
  // ==========================================================

  const getTasksByType = useCallback(

    (taskType: TaskType) => {

      return tasks.filter(
        task => task.type === taskType
      )

    },

    [tasks]

  )


  // ==========================================================
  // GET COMPLETE TASK DETAILS
  // ==========================================================

  const getTaskDetails = useCallback(

    async (taskId: string) => {

      return getTask(taskId)

    },

    []

  )


  // ==========================================================
  // CANCEL BACKGROUND TASK
  // ==========================================================

  const cancelBackgroundTask = async (

    taskId: string

  ): Promise<void> => {

    await cancelMutation.mutateAsync(taskId)

  }


  // ==========================================================
  // REMOVE FINISHED TASK
  // ==========================================================

  const removeTask = async (

    taskId: string

  ): Promise<void> => {

    await deleteMutation.mutateAsync(taskId)

  }


  // ==========================================================
  // CLEAR FINISHED TASK HISTORY
  // ==========================================================

  const clearFinished = async (): Promise<void> => {

    await clearMutation.mutateAsync()

  }


  // ==========================================================
  // TASK PANEL CONTROLS
  // ==========================================================

  const openPanel = useCallback(() => {

    setIsPanelOpen(true)

  }, [])


  const closePanel = useCallback(() => {

    setIsPanelOpen(false)

  }, [])


  const togglePanel = useCallback(() => {

    setIsPanelOpen(previous => !previous)

  }, [])


  // ==========================================================
  // CONTEXT VALUE
  // ==========================================================

  const value: TaskContextValue = {

    tasks,

    activeTasks,

    queuedTasks,

    runningTasks,

    completedTasks,

    failedTasks,

    cancelledTasks,

    finishedTasks,

    statistics,

    activeCount,

    hasActiveTasks,

    isLoading: taskQuery.isLoading,

    isError: taskQuery.isError,

    error: taskQuery.isError

      ? getApiErrorMessage(taskQuery.error)

      : null,

    isPanelOpen,

    isCancelling: cancelMutation.isPending,

    isClearing: clearMutation.isPending,

    openPanel,

    closePanel,

    togglePanel,

    refreshTasks,

    findTask,

    findActiveTask,

    getTasksByType,

    getTaskDetails,

    cancelBackgroundTask,

    removeTask,

    clearFinished,

  }


  // ==========================================================
  // PROVIDER
  // ==========================================================

  return (

    <TaskContext.Provider value={value}>

      {children}

    </TaskContext.Provider>

  )

}


// ============================================================
// CUSTOM HOOK
// ============================================================

export function useTasks(): TaskContextValue {

  const context = useContext(TaskContext)

  if (!context) {

    throw new Error(
      "useTasks must be used inside TaskProvider."
    )

  }

  return context

}


export default TaskProvider
