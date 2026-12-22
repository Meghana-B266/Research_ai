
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

  return (

    <BrowserRouter>

      <TaskProvider>

        <AppRoutes />

      </TaskProvider>

    </BrowserRouter>

  )

}


export default App
