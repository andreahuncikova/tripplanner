import { Outlet } from 'react-router-dom'

// Root of the app: the page from router.tsx is shown in its <Outlet />. The logged-in user and the socket come from the providers in main.tsx.
export default function App() {
  return (
    <div className="min-h-dvh">
      <Outlet />
    </div>
  )
}
