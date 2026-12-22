
import {
  useState,
  useRef,
  useEffect,
} from 'react'

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { useNavigate } from 'react-router-dom'

import {
  Upload,
  FileText,
  CheckCircle,
  AlertCircle,
  Loader2,
  Network,
  BookOpen,
  Brain,
  Clock,
  X,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  Database,
} from 'lucide-react'

import toast from 'react-hot-toast'

import {
  uploadPaper,
  getUploadStatus,
  getAllTasks,
  cancelTask,
  getApiErrorMessage,
  isTaskActive,
} from '../api/client'

import type {
  UploadResponse,
} from '../api/client'


// ============================================================
// CONFIGURATION
// ============================================================

const MAX_FILE_SIZE = 50 * 1024 * 1024

const STORAGE_KEY = 'research-kg-current-upload'

type UploadJob = UploadResponse


// ============================================================
// LOCAL STORAGE HELPERS
// ============================================================

function getSavedPaperId(): string {

  try {

    return localStorage.getItem(
      STORAGE_KEY
    ) || ''

  } catch {

    return ''

  }

}


function savePaperId(paperId: string) {

  try {

    localStorage.setItem(
      STORAGE_KEY,
      paperId
    )

  } catch {

    // Storage may be unavailable.

  }

}


function removeSavedPaperId() {

  try {

    localStorage.removeItem(
      STORAGE_KEY
    )

  } catch {

    // Storage may be unavailable.

  }

}


// ============================================================
// STATUS LABEL
// ============================================================

function getStatusLabel(
  status?: string
): string {

  switch (status) {

    case 'queued':
      return 'Waiting for AI resources'

    case 'extracting':
      return 'Extracting research information'

    case 'saving':
      return 'Building knowledge graph'

    case 'analyzing':
      return 'Analyzing research paper'

    case 'completed':
      return 'Processing completed'

    case 'duplicate':
      return 'Paper already exists'

    case 'saved':
      return 'Paper available'

    case 'failed':
      return 'Processing failed'

    case 'cancelled':
      return 'Processing cancelled'

    default:
      return 'Ready to upload'

  }

}


// ============================================================
// MAIN COMPONENT
// ============================================================

export default function UploadPage() {

  const navigate = useNavigate()

  const queryClient = useQueryClient()

  const fileInputRef =
    useRef<HTMLInputElement>(null)

  const notifiedRef =
    useRef<string>('')


  // ==========================================================
  // COMPONENT STATE
  // ==========================================================

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null)

  const [dragging, setDragging] =
    useState(false)

  const [paperId, setPaperId] =
    useState<string>(getSavedPaperId)

  const [initialJob, setInitialJob] =
    useState<UploadJob | null>(null)

  const [validationError, setValidationError] =
    useState('')

  const [hideRecovery, setHideRecovery] =
    useState(false)


  // ==========================================================
  // RECOVER EXISTING BACKGROUND TASKS
  // ==========================================================

  const taskQuery = useQuery({

    queryKey: ['pdf-upload-tasks'],

    queryFn: () =>
      getAllTasks(
        undefined,
        'pdf_upload'
      ),

    refetchInterval: 3000,

    refetchOnWindowFocus: true,

    retry: 1,

  })


  const uploadTasks =
    taskQuery.data?.tasks || []


  useEffect(() => {

    if (
      paperId ||
      hideRecovery
    ) {
      return
    }

    const latestTask = uploadTasks.find(
      task =>
        task.resource_id &&
        isTaskActive(task.status)
    )

    if (latestTask?.resource_id) {

      setPaperId(
        latestTask.resource_id
      )

      savePaperId(
        latestTask.resource_id
      )

    }

  }, [
    paperId,
    uploadTasks,
    hideRecovery,
  ])


  // ==========================================================
  // UPLOAD STATUS QUERY
  // ==========================================================

  const statusQuery = useQuery<UploadResponse>({

    queryKey: [
      'upload-status',
      paperId,
    ],

    queryFn: () =>
      getUploadStatus(paperId),

    enabled: Boolean(paperId),

    refetchInterval: (query) => {

      const status =
        query.state.data?.status

      if (!status) {
        return query.state.status === 'error'
          ? false
          : 2000
      }

      return isTaskActive(status)
        ? 2000
        : false

    },

    refetchOnWindowFocus: true,

    refetchOnMount: 'always',

    retry: 1,

  })


  // ==========================================================
  // CURRENT UPLOAD JOB
  // ==========================================================

  const currentJob: UploadJob | null =

    statusQuery.data ??

    (
      initialJob?.paper_id === paperId
        ? initialJob
        : null
    )


  const processing = isTaskActive(
    currentJob?.status
  )


  const successful =

    currentJob?.status === 'completed' ||

    currentJob?.status === 'duplicate' ||

    currentJob?.status === 'saved'


  const failed =
    currentJob?.status === 'failed'


  const cancelled =
    currentJob?.status === 'cancelled'


  const progress = Math.min(

    100,

    Math.max(
      0,
      currentJob?.progress ?? 0
    )

  )


  // ==========================================================
  // UPLOAD MUTATION
  // ==========================================================

  const uploadMutation = useMutation<

    UploadResponse,

    Error,

    File

  >({

    mutationFn: async (file) => {

      const formData = new FormData()

      formData.append(
        'file',
        file
      )

      return uploadPaper(formData)

    },


    onSuccess: (data) => {

      setInitialJob(data)

      setPaperId(data.paper_id)

      savePaperId(data.paper_id)

      setHideRecovery(false)

      notifiedRef.current = ''

      queryClient.setQueryData(

        [
          'upload-status',
          data.paper_id,
        ],

        data

      )

      queryClient.invalidateQueries({

        queryKey: [
          'pdf-upload-tasks',
        ],

      })

      queryClient.invalidateQueries({

        queryKey: [
          'background-tasks',
        ],

      })

      if (data.duplicate) {

        toast(
          data.message ||
          'This paper already exists.'
        )

      } else {

        toast.success(
          'PDF received successfully.'
        )

      }

    },


    onError: (error) => {

      const message =
        getApiErrorMessage(error)

      setValidationError(message)

      toast.error(message)

    },

  })


  // ==========================================================
  // CANCEL TASK MUTATION
  // ==========================================================

  const cancelMutation = useMutation({

    mutationFn: (taskId: string) =>
      cancelTask(taskId),


    onSuccess: () => {

      toast.success(
        'Cancellation requested.'
      )

      statusQuery.refetch()

      queryClient.invalidateQueries({

        queryKey: [
          'pdf-upload-tasks',
        ],

      })

      queryClient.invalidateQueries({

        queryKey: [
          'background-tasks',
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
  // REFRESH GRAPH AND PAPER DATA
  // ==========================================================

  useEffect(() => {

    if (!currentJob?.graph_ready) {
      return
    }

    queryClient.invalidateQueries({

      queryKey: ['papers'],

    })

    queryClient.invalidateQueries({

      queryKey: ['graph'],

    })

    queryClient.invalidateQueries({

      queryKey: ['years'],

    })

    queryClient.invalidateQueries({

      queryKey: ['authors'],

    })

    queryClient.invalidateQueries({

      queryKey: ['timeline'],

    })

  }, [

    currentJob?.graph_ready,

    currentJob?.paper_id,

    queryClient,

  ])


  // ==========================================================
  // PROCESSING COMPLETION
  // ==========================================================

  useEffect(() => {

    if (!currentJob) {
      return
    }

    const notificationKey =

      `${currentJob.task_id ||
        currentJob.paper_id}:${currentJob.status}`


    if (
      notifiedRef.current ===
      notificationKey
    ) {
      return
    }


    if (
      currentJob.status === 'completed'
    ) {

      notifiedRef.current =
        notificationKey

      if (currentJob.warnings?.length) {

        toast(
          'Paper processed with analysis warnings.'
        )

      } else {

        toast.success(
          'Research paper processed successfully!'
        )

      }

      queryClient.invalidateQueries({

        queryKey: ['papers'],

      })

      queryClient.invalidateQueries({

        queryKey: ['graph'],

      })

      queryClient.invalidateQueries({

        queryKey: ['claims'],

      })

      queryClient.invalidateQueries({

        queryKey: ['negative-results'],

      })

      queryClient.invalidateQueries({

        queryKey: ['citations'],

      })

    } else if (
      currentJob.status === 'failed'
    ) {

      notifiedRef.current =
        notificationKey

      toast.error(

        currentJob.error ||

        'PDF processing failed.'

      )

    } else if (
      currentJob.status === 'cancelled'
    ) {

      notifiedRef.current =
        notificationKey

      toast(
        'PDF processing cancelled.'
      )

    }

  }, [
    currentJob,
    queryClient,
  ])


  // ==========================================================
  // FILE VALIDATION
  // ==========================================================

  function handleFile(file?: File) {

    if (!file) {
      return
    }

    setValidationError('')

    if (
      !file.name
        .toLowerCase()
        .endsWith('.pdf')
    ) {

      setValidationError(
        'Please select a valid PDF file.'
      )

      toast.error(
        'Only PDF files are supported.'
      )

      return

    }


    if (
      file.size > MAX_FILE_SIZE
    ) {

      setValidationError(
        'PDF file size must not exceed 50 MB.'
      )

      toast.error(
        'File is too large.'
      )

      return

    }


    if (file.size === 0) {

      setValidationError(
        'The selected PDF is empty.'
      )

      return

    }


    setSelectedFile(file)

  }


  // ==========================================================
  // START UPLOAD
  // ==========================================================

  function handleUpload() {

    if (!selectedFile) {

      toast.error(
        'Please select a PDF first.'
      )

      return

    }

    if (uploadMutation.isPending) {
      return
    }

    setValidationError('')

    uploadMutation.mutate(
      selectedFile
    )

  }


  // ==========================================================
  // RESET PAGE
  // ==========================================================

  function resetUpload() {

    setHideRecovery(true)

    setSelectedFile(null)

    setInitialJob(null)

    setPaperId('')

    setValidationError('')

    removeSavedPaperId()

    uploadMutation.reset()

    if (fileInputRef.current) {

      fileInputRef.current.value = ''

    }

  }


  // ==========================================================
  // CANCEL CURRENT UPLOAD
  // ==========================================================

  function handleCancel() {

    if (!currentJob?.task_id) {

      toast.error(
        'No active task ID available.'
      )

      return

    }

    if (
      !window.confirm(
        'Cancel this background task? ' +
        'Already saved graph data will not be removed.'
      )
    ) {
      return
    }

    cancelMutation.mutate(
      currentJob.task_id
    )

  }


  // ==========================================================
  // SELECT ANOTHER BACKGROUND TASK
  // ==========================================================

  function openUploadTask(
    resourceId: string
  ) {

    setInitialJob(null)

    setPaperId(resourceId)

    savePaperId(resourceId)

    setHideRecovery(false)

    setValidationError('')

  }


  // ==========================================================
  // PROCESSING STAGES
  // ==========================================================

  const stages = [

    {
      title: 'PDF received',
      description: 'Validate and extract PDF text',
      threshold: 10,
      icon: FileText,
    },

    {
      title: 'Entity extraction',
      description: 'Identify authors, keywords and methods',
      threshold: 20,
      icon: Brain,
    },

    {
      title: 'Knowledge graph',
      description: 'Store research entities in Neo4j',
      threshold: 45,
      icon: Network,
    },

    {
      title: 'Research analysis',
      description: 'Verify claims and analyze citations',
      threshold: 60,
      icon: ShieldCheck,
    },

    {
      title: 'Completed',
      description: 'Research results are ready',
      threshold: 100,
      icon: CheckCircle,
    },

  ]


  // ==========================================================
  // PAGE UI
  // ==========================================================

  return (

    <div className="
      p-8
      space-y-6
      max-w-5xl
      mx-auto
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
          gap-3
        ">

          <Upload
            size={25}
            className="text-accent"
          />

          Upload Research Paper

        </h1>

        <p className="
          text-sm
          text-muted
          mt-2
        ">

          Upload a research paper to extract
          knowledge, build relationships and
          perform AI-powered research analysis.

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

        <Clock
          size={20}
          className="
            text-accent
            shrink-0
            mt-1
          "
        />

        <div>

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Background Processing Enabled

          </h3>

          <p className="
            text-xs
            text-muted
            mt-1
            leading-relaxed
          ">

            You can navigate to other pages
            while your PDF is processing.
            AI tasks are queued automatically
            to avoid overloading your system.

          </p>

        </div>

      </div>


      {/* FILE INPUT */}

      <input

        ref={fileInputRef}

        type="file"

        accept=".pdf,application/pdf"

        className="hidden"

        onChange={(event) => {

          handleFile(
            event.target.files?.[0]
          )

        }}

      />


      {/* DRAG AND DROP AREA */}

      <div

        role="button"

        tabIndex={0}

        aria-label="Select a PDF file"

        onClick={() => {

          if (!uploadMutation.isPending) {

            fileInputRef.current?.click()

          }

        }}

        onKeyDown={(event) => {

          if (
            event.key === 'Enter' ||
            event.key === ' '
          ) {

            event.preventDefault()

            fileInputRef.current?.click()

          }

        }}

        onDragOver={(event) => {

          event.preventDefault()

          setDragging(true)

        }}

        onDragLeave={() => {

          setDragging(false)

        }}

        onDrop={(event) => {

          event.preventDefault()

          setDragging(false)

          if (!uploadMutation.isPending) {

            handleFile(
              event.dataTransfer.files[0]
            )

          }

        }}

        className={`
          card
          border-2
          border-dashed
          rounded-xl
          p-10
          text-center
          cursor-pointer
          transition-all

          ${
            dragging
              ? 'border-accent bg-accent/10'
              : 'border-border hover:border-accent/60'
          }
        `}

      >

        <div className="
          flex
          flex-col
          items-center
          gap-4
        ">

          <div className="
            w-16
            h-16
            rounded-2xl
            bg-accent/10
            flex
            items-center
            justify-center
          ">

            <Upload
              size={30}
              className="text-accent"
            />

          </div>

          <div>

            <h2 className="
              font-semibold
              text-text
            ">

              Drag and drop your PDF here

            </h2>

            <p className="
              text-sm
              text-muted
              mt-2
            ">

              or click to browse files

            </p>

          </div>

          <p className="
            text-xs
            text-muted
          ">

            PDF files only · Maximum 50 MB

          </p>

        </div>

      </div>


      {/* SELECTED FILE */}

      {selectedFile && (

        <div className="
          card
          flex
          items-center
          gap-4
        ">

          <FileText
            size={28}
            className="
              text-accent
              shrink-0
            "
          />

          <div className="
            flex-1
            min-w-0
          ">

            <p className="
              text-sm
              font-medium
              text-text
              break-all
            ">

              {selectedFile.name}

            </p>

            <p className="
              text-xs
              text-muted
              mt-1
            ">

              {
                (
                  selectedFile.size /
                  1024 /
                  1024
                ).toFixed(2)
              } MB

            </p>

          </div>

          <button

            disabled={
              uploadMutation.isPending
            }

            onClick={() => {

              setSelectedFile(null)

              if (fileInputRef.current) {

                fileInputRef.current.value = ''

              }

            }}

            className="
              text-muted
              hover:text-text
              disabled:opacity-50
            "

            title="Remove selected file"

          >

            <X size={20} />

          </button>

        </div>

      )}


      {/* VALIDATION ERROR */}

      {validationError && (

        <div className="
          card
          border-red-500/30
          bg-red-500/5
          flex
          items-start
          gap-3
        ">

          <AlertCircle

            size={19}

            className="
              text-red-500
              shrink-0
            "

          />

          <p className="
            text-sm
            text-red-400
          ">

            {validationError}

          </p>

        </div>

      )}


      {/* UPLOAD BUTTON */}

      <div className="
        flex
        flex-wrap
        items-center
        gap-3
      ">

        <button

          onClick={handleUpload}

          disabled={
            !selectedFile ||
            uploadMutation.isPending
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

          {uploadMutation.isPending ? (

            <>

              <Loader2

                size={17}

                className="animate-spin"

              />

              Uploading PDF...

            </>

          ) : (

            <>

              <Upload size={17} />

              {
                processing
                  ? 'Queue Another PDF'
                  : 'Upload and Process'
              }

            </>

          )}

        </button>


        {(successful || failed || cancelled) && (

          <button

            onClick={resetUpload}

            className="
              btn-secondary
              flex
              items-center
              gap-2
            "

          >

            <RefreshCw size={16} />

            New Upload

          </button>

        )}

      </div>


      {/* STATUS RECOVERY ERROR */}

      {statusQuery.isError && (

        <div className="
          card
          border-red-500/30
          space-y-3
        ">

          <p className="
            text-sm
            text-red-400
          ">

            Unable to recover upload status.

            The backend may have restarted,
            or the task may no longer exist.

          </p>

          <div className="
            flex
            flex-wrap
            gap-3
          ">

            <button

              className="btn-secondary"

              onClick={() =>
                statusQuery.refetch()
              }

            >

              Retry

            </button>

            <button

              className="btn-secondary"

              onClick={resetUpload}

            >

              Dismiss

            </button>

          </div>

        </div>

      )}


      {/* RECOVERING STATUS */}

      {paperId &&
        statusQuery.isLoading &&
        !currentJob && (

          <div className="
            card
            flex
            items-center
            gap-3
            text-muted
          ">

            <Loader2

              size={18}

              className="animate-spin"

            />

            Recovering upload progress...

          </div>

        )}


      {/* CURRENT JOB STATUS */}

      {currentJob && (

        <div className="
          card
          space-y-5
        ">


          {/* STATUS HEADER */}

          <div className="
            flex
            items-start
            justify-between
            gap-4
          ">

            <div className="
              flex
              items-start
              gap-3
            ">

              {processing ? (

                <Loader2

                  size={24}

                  className="
                    text-accent
                    animate-spin
                    shrink-0
                  "

                />

              ) : successful ? (

                <CheckCircle

                  size={24}

                  className="
                    text-green-500
                    shrink-0
                  "

                />

              ) : (

                <AlertCircle

                  size={24}

                  className="
                    text-red-400
                    shrink-0
                  "

                />

              )}

              <div>

                <h2 className="
                  text-lg
                  font-semibold
                  text-text
                ">

                  {
                    getStatusLabel(
                      currentJob.status
                    )
                  }

                </h2>

                <p className="
                  text-xs
                  text-muted
                  mt-1
                  break-all
                ">

                  {
                    currentJob.title ||

                    currentJob.filename ||

                    'Research Paper'
                  }

                </p>

              </div>

            </div>


            {currentJob.progress !== null && (

              <span className="
                text-xl
                font-bold
                text-accent
              ">

                {progress}%

              </span>

            )}

          </div>


          {/* PROGRESS BAR */}

          {currentJob.progress !== null && (

            <div className="
              w-full
              h-3
              rounded-full
              bg-black/20
              overflow-hidden
            ">

              <div

                className={`
                  h-full
                  rounded-full
                  transition-all
                  duration-500

                  ${
                    failed || cancelled

                      ? 'bg-red-500'

                      : successful

                        ? 'bg-green-500'

                        : 'bg-accent'
                  }
                `}

                style={{
                  width: `${progress}%`,
                }}

              />

            </div>

          )}


          {/* CURRENT MESSAGE */}

          <p className="
            text-sm
            text-muted
          ">

            {
              currentJob.message ||

              'Waiting for processing status...'
            }

          </p>


          {/* PROCESSING STAGES */}

          <div className="
            space-y-4
            pt-2
          ">

            {stages.map((stage, index) => {

              const StageIcon =
                stage.icon

              const nextThreshold =

                stages[index + 1]?.threshold ??
                101


              const done =

                successful ||

                progress >= nextThreshold


              const active =

                processing &&

                progress >= stage.threshold &&

                progress < nextThreshold


              return (

                <div

                  key={stage.title}

                  className="
                    flex
                    items-center
                    gap-3
                  "

                >

                  <div className={`
                    w-10
                    h-10
                    rounded-xl
                    flex
                    items-center
                    justify-center
                    shrink-0

                    ${
                      done

                        ? 'bg-green-500/10 text-green-500'

                        : active

                          ? 'bg-accent/10 text-accent'

                          : 'bg-black/10 text-muted'
                    }
                  `}>

                    {done ? (

                      <CheckCircle size={19} />

                    ) : active ? (

                      <Loader2

                        size={19}

                        className="animate-spin"

                      />

                    ) : (

                      <StageIcon size={19} />

                    )}

                  </div>

                  <div className="flex-1">

                    <p className="
                      text-sm
                      font-medium
                      text-text
                    ">

                      {stage.title}

                    </p>

                    <p className="
                      text-xs
                      text-muted
                      mt-1
                    ">

                      {stage.description}

                    </p>

                  </div>

                  <span className={`
                    text-xs

                    ${
                      done

                        ? 'text-green-500'

                        : active

                          ? 'text-accent'

                          : 'text-muted'
                    }
                  `}>

                    {
                      done

                        ? 'Completed'

                        : active

                          ? 'Processing'

                          : 'Pending'
                    }

                  </span>

                </div>

              )

            })}

          </div>


          {/* CANCEL BUTTON */}

          {processing &&
            currentJob.task_id && (

              <button

                onClick={handleCancel}

                disabled={
                  cancelMutation.isPending
                }

                className="
                  flex
                  items-center
                  gap-2
                  text-sm
                  text-red-400
                  hover:text-red-300
                  disabled:opacity-50
                "

              >

                {cancelMutation.isPending ? (

                  <Loader2

                    size={16}

                    className="animate-spin"

                  />

                ) : (

                  <X size={16} />

                )}

                Cancel Processing

              </button>

            )}


          {/* ERROR MESSAGE */}

          {failed && (

            <div className="
              rounded-lg
              border
              border-red-500/30
              bg-red-500/5
              p-4
            ">

              <p className="
                text-sm
                text-red-400
                font-medium
              ">

                Processing failed

              </p>

              <p className="
                text-xs
                text-muted
                mt-2
              ">

                {
                  currentJob.error ||

                  'Check the backend terminal and Ollama.'
                }

              </p>

            </div>

          )}


          {/* ANALYSIS WARNINGS */}

          {!!currentJob.warnings?.length && (

            <div className="
              rounded-lg
              border
              border-yellow-500/30
              bg-yellow-500/5
              p-4
              space-y-3
            ">

              <h3 className="
                text-sm
                font-semibold
                text-yellow-500
                flex
                items-center
                gap-2
              ">

                <AlertCircle size={17} />

                Analysis Warnings

              </h3>

              {currentJob.warnings.map(

                (warning: string, index: number) => (

                  <p

                    key={index}

                    className="
                      text-xs
                      text-muted
                    "

                  >

                    • {warning}

                  </p>

                )

              )}

            </div>

          )}

        </div>

      )}


      {/* KNOWLEDGE GRAPH READY */}

      {currentJob?.graph_ready && (

        <div className="
          card
          border-green-500/20
          space-y-5
        ">

          <div className="
            flex
            items-center
            gap-3
          ">

            <Database

              size={23}

              className="text-green-500"

            />

            <div>

              <h2 className="
                text-lg
                font-semibold
                text-text
              ">

                Knowledge Graph Ready

              </h2>

              <p className="
                text-xs
                text-muted
                mt-1
              ">

                Your research paper is available
                in the knowledge graph.

                {processing && (

                  <> Detailed analysis is still running.</>

                )}

              </p>

            </div>

          </div>


          {/* PAPER DETAILS */}

          <div className="
            space-y-3
            border-t
            border-border
            pt-4
          ">

            <div>

              <p className="
                text-xs
                text-muted
              ">

                Paper Title

              </p>

              <p className="
                text-sm
                font-medium
                text-text
                mt-1
              ">

                {
                  currentJob.title ||

                  'Research Paper'
                }

              </p>

            </div>


            <div>

              <p className="
                text-xs
                text-muted
              ">

                Authors

              </p>

              <p className="
                text-sm
                text-text
                mt-1
              ">

                {
                  (currentJob.authors || [])
                    .join(', ') ||

                  'Not available'
                }

                {
                  currentJob.year
                    ? ` · ${currentJob.year}`
                    : ''
                }

              </p>

            </div>


            {/* KEYWORDS */}

            {!!currentJob.keywords?.length && (

              <div>

                <p className="
                  text-xs
                  text-muted
                  mb-2
                ">

                  Keywords

                </p>

                <div className="
                  flex
                  flex-wrap
                  gap-2
                ">

                  {currentJob.keywords

                    .slice(0, 12)

                    .map((keyword: string, index: number) => (

                      <span

                        key={`${keyword}-${index}`}

                        className="
                          badge-purple
                          text-xs
                        "

                      >

                        {keyword}

                      </span>

                    ))}

                </div>

              </div>

            )}


            {/* METHODS */}

            {!!currentJob.methods?.length && (

              <div>

                <p className="
                  text-xs
                  text-muted
                  mb-2
                ">

                  Research Methods

                </p>

                <div className="
                  flex
                  flex-wrap
                  gap-2
                ">

                  {currentJob.methods.map(

                    (method: string, index: number) => (

                      <span

                        key={`${method}-${index}`}

                        className="
                          rounded-lg
                          bg-accent/10
                          text-accent
                          px-3
                          py-1
                          text-xs
                        "

                      >

                        {method}

                      </span>

                    )

                  )}

                </div>

              </div>

            )}

          </div>


          {/* NAVIGATION BUTTONS */}

          <div className="
            grid
            grid-cols-1
            sm:grid-cols-2
            gap-3
          ">

            <button

              onClick={() =>
                navigate('/graph')
              }

              className="
                btn-primary
                flex
                items-center
                justify-center
                gap-2
              "

            >

              <Network size={17} />

              Explore Knowledge Graph

            </button>


            <button

              onClick={() =>
                navigate('/papers')
              }

              className="
                btn-secondary
                flex
                items-center
                justify-center
                gap-2
              "

            >

              <FileText size={17} />

              View Research Papers

            </button>


            <button

              onClick={() =>
                navigate('/analysis')
              }

              className="
                btn-secondary
                flex
                items-center
                justify-center
                gap-2
              "

            >

              <ShieldCheck size={17} />

              Research Analysis

            </button>


            <button

              onClick={() =>
                navigate('/reading-path')
              }

              className="
                btn-secondary
                flex
                items-center
                justify-center
                gap-2
              "

            >

              <BookOpen size={17} />

              Smart Reading Path

            </button>

          </div>

        </div>

      )}


      {/* RECENT BACKGROUND UPLOADS */}

      {uploadTasks.length > 0 && (

        <div className="
          card
          space-y-4
        ">

          <div className="
            flex
            items-center
            justify-between
          ">

            <h2 className="
              text-lg
              font-semibold
              text-text
              flex
              items-center
              gap-2
            ">

              <Clock

                size={19}

                className="text-accent"

              />

              Recent Upload Tasks

            </h2>

            <button

              onClick={() =>
                taskQuery.refetch()
              }

              className="
                text-muted
                hover:text-accent
              "

              title="Refresh tasks"

            >

              <RefreshCw size={17} />

            </button>

          </div>


          {uploadTasks.slice(0, 10).map(task => (

            <button

              key={task.id}

              disabled={!task.resource_id}

              onClick={() => {

                if (task.resource_id) {

                  openUploadTask(
                    task.resource_id
                  )

                }

              }}

              className={`
                w-full
                rounded-xl
                border
                p-4
                text-left
                transition-all

                ${
                  task.resource_id === paperId

                    ? 'border-accent/50 bg-accent/5'

                    : 'border-border hover:border-accent/30'
                }
              `}

            >

              <div className="
                flex
                items-center
                gap-3
              ">

                {isTaskActive(task.status) ? (

                  <Loader2

                    size={19}

                    className="
                      text-accent
                      animate-spin
                      shrink-0
                    "

                  />

                ) : task.status === 'completed' ? (

                  <CheckCircle

                    size={19}

                    className="
                      text-green-500
                      shrink-0
                    "

                  />

                ) : (

                  <AlertCircle

                    size={19}

                    className="
                      text-red-400
                      shrink-0
                    "

                  />

                )}

                <div className="
                  flex-1
                  min-w-0
                ">

                  <p className="
                    text-sm
                    font-medium
                    text-text
                    truncate
                  ">

                    {
                      task.metadata?.filename ||

                      task.title
                    }

                  </p>

                  <p className="
                    text-xs
                    text-muted
                    mt-1
                  ">

                    {task.message}

                  </p>

                </div>

                <span className="
                  text-xs
                  text-accent
                  capitalize
                ">

                  {task.status}

                </span>

                <ArrowRight

                  size={16}

                  className="text-muted"

                />

              </div>


              {isTaskActive(task.status) && (

                <div className="
                  mt-3
                  h-1.5
                  rounded-full
                  bg-black/20
                  overflow-hidden
                ">

                  <div

                    className="
                      h-full
                      rounded-full
                      bg-accent
                      transition-all
                    "

                    style={{

                      width: `${
                        Math.max(
                          0,
                          Math.min(
                            100,
                            task.progress
                          )
                        )
                      }%`,

                    }}

                  />

                </div>

              )}

            </button>

          ))}

        </div>

      )}


      {/* FEATURE INFORMATION */}

      <div className="
        grid
        grid-cols-1
        md:grid-cols-3
        gap-4
      ">

        <div className="
          card
          space-y-2
        ">

          <Brain

            size={24}

            className="text-accent"

          />

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            AI Entity Extraction

          </h3>

          <p className="
            text-xs
            text-muted
            leading-relaxed
          ">

            Extract research concepts,
            authors, keywords and methods
            using the local AI model.

          </p>

        </div>


        <div className="
          card
          space-y-2
        ">

          <Network

            size={24}

            className="text-accent"

          />

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Knowledge Graph

          </h3>

          <p className="
            text-xs
            text-muted
            leading-relaxed
          ">

            Discover relationships between
            research papers and concepts
            through Neo4j.

          </p>

        </div>


        <div className="
          card
          space-y-2
        ">

          <ShieldCheck

            size={24}

            className="text-accent"

          />

          <h3 className="
            text-sm
            font-semibold
            text-text
          ">

            Research Analysis

          </h3>

          <p className="
            text-xs
            text-muted
            leading-relaxed
          ">

            Analyze research claims,
            negative results and
            citation relationships.

          </p>

        </div>

      </div>

    </div>

  )

}
