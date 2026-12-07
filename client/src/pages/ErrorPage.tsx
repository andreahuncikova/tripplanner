import { Link, useRouteError } from 'react-router-dom'

// Shown when a screen crashes while it renders, instead of an empty white page (errorElement in router.tsx).
// Looks like NotFound. The error itself is only written to the console, never shown to the user.
export default function ErrorPage() {
  const error = useRouteError()
  console.error(error)

  return (
    <main className="mx-auto max-w-md px-4 py-24">
      <h1 className="text-heading font-extrabold">Something went wrong</h1>
      <p className="mt-2 text-muted">The page could not be shown. Your trips are safe.</p>
      <div className="mt-4 flex gap-4">
        <button type="button" onClick={() => window.location.reload()} className="text-muted underline">Try again</button>
        <Link to="/dashboard" className="text-muted underline">Back to your trips</Link>
      </div>
    </main>
  )
}
