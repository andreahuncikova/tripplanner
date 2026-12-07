import { createBrowserRouter } from 'react-router-dom'
import App from './App'
import RequireAuth from './components/RequireAuth'
import AppShell from './components/layout/AppShell'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import JoinTrip from './pages/JoinTrip'
import NewTrip from './pages/NewTrip'
import NotFound from './pages/NotFound'
import ErrorPage from './pages/ErrorPage'
import Profile from './pages/Profile'
import ConfirmEmail from './pages/ConfirmEmail'
import ResetPassword from './pages/ResetPassword'
import UiGallery from './pages/UiGallery'
import TripLayout from './pages/trip/TripLayout'
import TripSettings from './pages/trip/TripSettings'
import { BudgetSection, ChatSection, ItinerarySection, PlanSection, StaysSection, TransportSection, TripIndex } from './pages/trip/sections'

// Every page of the app. App wraps them all and renders the current one in its <Outlet />.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    // A screen that crashes shows this page instead of an empty white page
    errorElement: <ErrorPage />,
    children: [
      { index: true,   element: <Landing /> },
      { path: 'login', element: <Login /> },
      // The link in the e-mail that confirms a new address; works without logging in
      { path: 'confirm-email', element: <ConfirmEmail /> },
      // The link in the "Forgot password?" e-mail; works without logging in
      { path: 'reset-password', element: <ResetPassword /> },
      // Overview of the UI components, for checking them against the mockups.
      { path: 'ui',    element: <UiGallery /> },
      {
        // Pages below need a logged-in user and sit next to the sidebar on desktop.
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: 'dashboard', element: <Dashboard /> },
              // Also the target of invite links: /join?code=A3BF92C1
              { path: 'join',      element: <JoinTrip /> },
              { path: 'new-trip',  element: <NewTrip /> },
              { path: 'profile',   element: <Profile /> },
              // Its own screen without the trip's tabs, as in the mockups
              { path: 'trips/:tripId/settings', element: <TripSettings /> },
              {
                path: 'trips/:tripId',
                element: <TripLayout />,
                children: [
                  { index: true,       element: <TripIndex /> },
                  { path: 'plan',      element: <PlanSection /> },
                  { path: 'stays',     element: <StaysSection /> },
                  { path: 'transport', element: <TransportSection /> },
                  { path: 'itinerary', element: <ItinerarySection /> },
                  { path: 'budget',    element: <BudgetSection /> },
                  { path: 'chat',      element: <ChatSection /> },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])
