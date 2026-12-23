
import { useState, type FormEvent } from "react"
import { authenticate, cloudMode } from "./api/client"
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom"

import Layout from "./components/Layout"
import TaskPanel from "./components/TaskPanel"

import { TaskProvider } from "./context/TaskContext"

import UploadPage from "./pages/UploadPage"
import PapersPage from "./pages/PapersPage"
import GraphPage from "./pages/GraphPage"
import AuthorsPage from "./pages/AuthorsPage"
import AnalysisPage from "./pages/AnalysisPage"
import HypothesisPage from "./pages/HypothesisPage"
import ReadingPathPage from "./pages/ReadingPathPage"


// ============================================================
// APPLICATION ROUTES
// ============================================================

function AppRoutes() {

  return (

    <>

      <Layout>

        <Routes>

          {/* DEFAULT PAGE */}

          <Route
            path="/"
            element={
              <Navigate to="/upload" replace />
            }
          />


          {/* PDF UPLOAD */}

          <Route
            path="/upload"
            element={<UploadPage />}
          />


          {/* PAPER MANAGEMENT */}

          <Route
            path="/papers"
            element={<PapersPage />}
          />


          {/* KNOWLEDGE GRAPH */}

          <Route
            path="/graph"
            element={<GraphPage />}
          />


          {/* AUTHOR DNA */}

          <Route
            path="/authors"
            element={<AuthorsPage />}
          />


          {/* RESEARCH ANALYSIS */}

          <Route
            path="/analysis"
            element={<AnalysisPage />}
          />


          {/* HYPOTHESIS ENGINE */}

          <Route
            path="/hypothesis"
            element={<HypothesisPage />}
          />


          {/* SMART READING PATH */}

          <Route
            path="/reading-path"
            element={<ReadingPathPage />}
          />


          {/* FALLBACK ROUTE */}

          <Route
            path="*"
            element={
              <Navigate to="/upload" replace />
            }
          />

        </Routes>

      </Layout>


      {/* GLOBAL BACKGROUND TASK DASHBOARD */}

      <TaskPanel />

    </>

  )

}


// ============================================================
// ROOT APPLICATION
// ============================================================

function App() {
  const [authenticated, setAuthenticated] = useState(!cloudMode)
  const [accessCode, setAccessCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      await authenticate(accessCode)
      setAccessCode("")
      setAuthenticated(true)
    } catch {
      setError("Access denied or the backend is unavailable. Check the access code and try again.")
    } finally {
      setBusy(false)
    }
  }

  if (!authenticated) return (
    <div className="min-h-screen grid place-items-center bg-slate-950 text-white p-6">
      <form className="w-full max-w-md rounded-xl bg-slate-900 p-8 space-y-4 border border-slate-700" onSubmit={signIn}>
        <h1 className="text-2xl font-semibold">Research AI</h1>
        <p className="text-slate-300">Enter your private demo access code to continue.</p>
        <label className="block text-sm" htmlFor="access-code">Access code</label>
        <input id="access-code" type="password" autoComplete="current-password" value={accessCode} onChange={e => setAccessCode(e.target.value)} className="w-full rounded bg-slate-800 border border-slate-600 p-3" required />
        {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
        <button type="submit" disabled={busy} className="w-full bg-indigo-600 rounded p-3 font-medium disabled:opacity-50">{busy ? "Connecting..." : "Continue"}</button>
      </form>
    </div>
  )

  return (

    <BrowserRouter>

      <TaskProvider>

        <AppRoutes />

      </TaskProvider>

    </BrowserRouter>

  )

}


export default App
