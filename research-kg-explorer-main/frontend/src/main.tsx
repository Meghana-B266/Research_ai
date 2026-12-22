
import React from "react"
import ReactDOM from "react-dom/client"

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"

import { Toaster } from "react-hot-toast"

import App from "./App"

import "./index.css"


// ============================================================
// GLOBAL QUERY CLIENT
// ============================================================

const queryClient = new QueryClient({

  defaultOptions: {

    queries: {

      staleTime: 30_000,

      gcTime: 10 * 60 * 1000,

      retry: 1,

      refetchOnWindowFocus: false,

      refetchOnReconnect: true,

    },

    mutations: {

      retry: false,

    },

  },

})


// ============================================================
// APPLICATION ENTRY POINT
// ============================================================

ReactDOM.createRoot(
  document.getElementById("root")!
).render(

  <React.StrictMode>

    <QueryClientProvider client={queryClient}>

      <App />

      <Toaster

        position="top-right"

        reverseOrder={false}

        gutter={8}

        toastOptions={{

          duration: 4000,

          style: {

            background: "#1e293b",

            color: "#f1f5f9",

            border: "1px solid #334155",

            borderRadius: "10px",

            fontSize: "13px",

            padding: "12px 16px",

          },

          success: {

            duration: 3500,

            iconTheme: {

              primary: "#22c55e",

              secondary: "#ffffff",

            },

          },

          error: {

            duration: 5000,

            iconTheme: {

              primary: "#ef4444",

              secondary: "#ffffff",

            },

          },

          loading: {

            iconTheme: {

              primary: "#8b5cf6",

              secondary: "#ffffff",

            },

          },

        }}

      />

    </QueryClientProvider>

  </React.StrictMode>

)
